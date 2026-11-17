<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\MarketplacePayout;
use App\Models\PaytrPaymentSession;
use App\Models\PremiumPayment;
use App\Models\SiteSetting;
use App\Services\CommissionService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class EarningsController extends Controller
{
    public function roomDonations(Request $request)
    {
        $validated = $request->validate(['room_id' => ['sometimes', 'required', 'string', 'max:255']]);
        $roomId = $validated['room_id'] ?? null;

        [$roomPayments, $storeRoomPayments] = $this->roomDonationPayments((int) $request->user()->id);
        $donations = $roomPayments->toBase()->concat($storeRoomPayments)
            ->sortByDesc('paid_at')
            ->map(function ($payment) {
                $meta = $this->donationMetadata($payment);
                $isStorePayment = $payment instanceof PremiumPayment;
                $isAnonymous = in_array($meta['is_anonymous'] ?? false, [true, 1, '1'], true);

                return [
                    'id' => ($isStorePayment ? 'store-' : 'paytr-') . $payment->id,
                    'room_id' => isset($meta['room_id']) ? (string) $meta['room_id'] : null,
                    'room_title' => $meta['room_title'] ?? 'Grup Seansı',
                    'is_anonymous' => $isAnonymous,
                    'donor_name' => $isAnonymous ? 'Rumuz' : ($payment->user?->name ?? 'Rumuz Bağışçı'),
                    'donor_avatar' => $isAnonymous ? null : ($meta['donor_avatar'] ?? $payment->user?->profile_image ?? $payment->user?->avatar_url),
                    'amount' => (float) ($meta['duyu_amount'] ?? ($isStorePayment ? $payment->amount : $payment->amount_paid)),
                    'paid_at' => $payment->paid_at?->toIso8601String(),
                ];
            })
            ->filter(fn ($donation) => $roomId === null || $donation['room_id'] === $roomId)
            ->values();

        return response()->json(['donations' => $donations]);
    }

    private function roomDonationPayments(int $userId): array
    {
        $roomPayments = PaytrPaymentSession::query()
            ->where('psychologist_id', $userId)
            ->where('payment_type', 'room_donation')
            ->where('status', 'paid')
            ->with('user')
            ->get();

        $storeRoomPayments = PremiumPayment::query()
            ->where('status', 'paid')
            ->where('plan_code', 'like', 'room_donation_%')
            ->where('meta->room_owner_user_id', $userId)
            ->with('user')
            ->get();

        return [$roomPayments, $storeRoomPayments];
    }

    private function donationMetadata(PaytrPaymentSession|PremiumPayment $payment): array
    {
        if ($payment instanceof PremiumPayment) {
            return $payment->meta ?? [];
        }

        $prefix = '__room_donation__';
        if (is_string($payment->note) && str_starts_with($payment->note, $prefix)) {
            $meta = json_decode(substr($payment->note, strlen($prefix)), true);
            return is_array($meta) ? $meta : [];
        }

        return [];
    }

    /**
     * Oturum sahibi kullanıcının kazançlarını döndürür.
     * Masa yöneticisi: oda bağışı ödemeleri
     * Psikolog: randevu ödemeleri + oda bağışları
     */
    public function summary(Request $request)
    {
        $user = $request->user();
        $userId = (int) $user->id;

        // Randevu ödemeleri (psikolog)
        $appointmentPayments = PaytrPaymentSession::query()
            ->where('psychologist_id', $userId)
            ->where('payment_type', 'appointment')
            ->where('status', 'paid')
            ->where(function ($q) {
                // İade edilmiş (full_refunded) randevuların ödemesi psikolog kazancına sayılmaz
                $q->whereNull('appointment_id')
                    ->orWhereNotIn('appointment_id', function ($sub) {
                        $sub->select('id')->from('appointments')->where('refund_status', 'full_refunded');
                    });
            })
            ->orderByDesc('paid_at')
            ->get();

        [$roomPayments, $storeRoomPayments] = $this->roomDonationPayments($userId);
        $tumOdemeler = $roomPayments
            ->merge($storeRoomPayments)
            ->merge($appointmentPayments)
            ->sortByDesc('paid_at')
            ->values();

        $toplam = (float) $tumOdemeler->sum(function ($payment) {
            return $payment instanceof PremiumPayment
                ? (float) $payment->amount
                : (float) $payment->amount_paid;
        });
        // Kademeli komisyon: her ödemeye KENDİ tarihindeki oran uygulanır. Bağışlar sabit orandır.
        $commission = app(CommissionService::class);
        $odemeTutari = fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid;
        $komisyonOraniOf = function ($s) use ($commission, $user) {
            $isAppointment = !($s instanceof PremiumPayment) && $s->payment_type === 'appointment';
            return $isAppointment ? $commission->rateFor($user, $s->paid_at) : $commission->donationRate();
        };
        $kesintiOf = fn ($s) => round($odemeTutari($s) * $komisyonOraniOf($s) / 100, 2);
        $toplamKesinti = round((float) $tumOdemeler->sum($kesintiOf), 2);
        $toplamNet = $toplam - $toplamKesinti;

        // Seans ve bağış (masa yöneticisi) net gelirleri ayrı: seans PayTR ile otomatik ödenir, bağış elle çekilir
        $seansNet = 0.0;
        $bagisNet = 0.0;
        foreach ($tumOdemeler as $odeme) {
            $odemeNet = $odemeTutari($odeme) - $kesintiOf($odeme);
            if (!($odeme instanceof PremiumPayment) && $odeme->payment_type === 'appointment') {
                $seansNet += $odemeNet;
            } else {
                $bagisNet += $odemeNet;
            }
        }

        $haftaBasi = Carbon::now()->startOfWeek();
        $ayBasi = Carbon::now()->startOfMonth();

        $haftalikToplam = (float) $tumOdemeler
            ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($haftaBasi))
            ->sum(fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid);
        $aylikToplam = (float) $tumOdemeler
            ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($ayBasi))
            ->sum(fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid);

        // Haftalık dağılım: Pzt-Paz son 7 gün
        $gunAdi = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
        $haftalikDagilim = [];
        for ($i = 0; $i < 7; $i++) {
            $g = $haftaBasi->copy()->addDays($i);
            $tutar = (float) $tumOdemeler
                ->filter(fn ($s) => $s->paid_at && $s->paid_at->toDateString() === $g->toDateString())
                ->sum(fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid);
            $haftalikDagilim[] = ['label' => $gunAdi[$i], 'tutar' => $tutar, 'tarih' => $g->toDateString()];
        }

        // Aylık: bu ayın 4 haftası
        $aylikDagilim = [];
        for ($w = 0; $w < 4; $w++) {
            $start = $ayBasi->copy()->addWeeks($w);
            $end = $start->copy()->addDays(6);
            $tutar = (float) $tumOdemeler
                ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($start) && $s->paid_at->lte($end))
                ->sum(fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid);
            $aylikDagilim[] = ['label' => ($w + 1) . '. Hafta', 'tutar' => $tutar];
        }

        // Aylara göre kazanç dağılımı (son 6 ay)
        $aylarVerisi = [];
        $ayAdlari = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
        for ($m = 5; $m >= 0; $m--) {
            $tarih = Carbon::now()->subMonths($m);
            $ayBaslangic = $tarih->copy()->startOfMonth();
            $ayBitis = $tarih->copy()->endOfMonth();
            $ayTutar = (float) $tumOdemeler
                ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($ayBaslangic) && $s->paid_at->lte($ayBitis))
                ->sum(fn ($s) => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid);
            $aySeans = $tumOdemeler
                ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($ayBaslangic) && $s->paid_at->lte($ayBitis))
                ->count();
            $ayKesinti = round((float) $tumOdemeler
                ->filter(fn ($s) => $s->paid_at && $s->paid_at->gte($ayBaslangic) && $s->paid_at->lte($ayBitis))
                ->sum($kesintiOf), 2);
            $aylarVerisi[] = [
                'ay' => $ayAdlari[$tarih->month - 1],
                'yil' => $tarih->year,
                'tutar' => $ayTutar,
                'seans' => $aySeans,
                'kesinti' => $ayKesinti,
            ];
        }

        $payoutsByAppointment = MarketplacePayout::query()
            ->whereNotNull('appointment_id')
            ->whereIn('appointment_id', $appointmentPayments->pluck('appointment_id')->filter()->all())
            ->get()
            ->keyBy('appointment_id');

        // Son işlemler — maksimum 50
        $islemler = $tumOdemeler->take(50)->map(function ($s) use ($payoutsByAppointment, $kesintiOf, $komisyonOraniOf, $odemeTutari) {
            $meta = $this->donationMetadata($s);
            $isAppointment = !($s instanceof PremiumPayment) && $s->payment_type === 'appointment';
            $payout = $isAppointment ? $payoutsByAppointment->get($s->appointment_id) : null;
            return [
                'id' => (string) $s->id,
                'tip' => 'gelir',
                'baslik' => $isAppointment ? 'Seans Ücreti' : 'Oda Bağışı',
                'aciklama' => $isAppointment ? ('Danışan Seansı' . ($s->appointment_id ? ' #' . $s->appointment_id : '')) : ($meta['room_title'] ?? 'Grup Seansı'),
                'danisan' => $s->user?->name ?? '',
                'donor_avatar' => $meta['donor_avatar'] ?? $s->user?->profile_image ?? $s->user?->avatar_url ?? null,
                'tutar' => $s instanceof PremiumPayment ? (float) $s->amount : (float) $s->amount_paid,
                'net_tutar' => $payout ? (float) $payout->net_amount : round($odemeTutari($s) - $kesintiOf($s), 2),
                'komisyon_tutari' => $payout ? (float) $payout->commission_amount : $kesintiOf($s),
                'komisyon_orani' => $payout ? (float) $payout->commission_rate : $komisyonOraniOf($s),
                'odeme_aktarim_durumu' => $payout?->status,
                'odeme_aktarim_tarihi' => optional($payout?->transferred_at)?->toIso8601String(),
                'tarih' => $s->paid_at?->toIso8601String(),
                'tarih_format' => $s->paid_at?->format('d M Y'),
                'durum' => 'tamamlandi',
            ];
        })->values();

        return response()->json([
            'bakiye' => $toplamNet,
            'toplam_kazanc' => $toplam,
            'toplam_kesinti' => $toplamKesinti,
            'toplam_net' => $toplamNet,
            'aylik_odeme' => app(\App\Services\MarketplacePayoutService::class)->monthlyPayoutInfo($user),
            'masa_geliri' => round($bagisNet, 2),
            'seans_geliri' => round($seansNet, 2),
            'cekilebilir_bakiye' => $commission->withdrawableBalance($user)['available'],
            'komisyon_yuzdesi' => $commission->rateFor($user),
            'masa_komisyon_yuzdesi' => $commission->donationRate(),
            'komisyon_kademeleri' => $commission->schedule($user),
            'bu_hafta' => $haftalikToplam,
            'bu_ay' => $aylikToplam,
            'seans_sayisi' => $tumOdemeler->count(),
            'haftalik' => $haftalikDagilim,
            'aylik' => $aylikDagilim,
            'aylar' => $aylarVerisi,
            'islemler' => $islemler,
        ]);
    }
}
