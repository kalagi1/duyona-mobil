<?php

namespace App\Services;

use App\Models\PaytrPaymentSession;
use App\Models\PremiumPayment;
use App\Models\SiteSetting;
use App\Models\User;
use App\Models\WithdrawalRequest;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Platform komisyonu — kademeli (psikoloğun onay tarihinden itibaren):
 *   1. ay  → komisyonIlkAy      (varsayılan %5)
 *   2. ay  → komisyonIkinciAy   (varsayılan %10)
 *   3. ay+ → platformKomisyon   (varsayılan %15, sürekli)
 * Oda (grup seansı) bağışları sabit orandır: bagisKomisyon (varsayılan %15).
 *
 * Oran, ödemenin yapıldığı tarihe göre hesaplanır; böylece her ödeme kendi tarihindeki orana tabi olur.
 */
class CommissionService
{
    public const DEFAULT_FIRST_MONTH = 5.0;
    public const DEFAULT_SECOND_MONTH = 10.0;
    public const DEFAULT_BASE = 15.0;
    public const DEFAULT_DONATION = 15.0;

    private function setting(string $key, float $default): float
    {
        $value = SiteSetting::query()->where('key', $key)->value('value');
        if ($value === null || trim((string) $value) === '' || !is_numeric($value)) {
            return $default;
        }

        return max(0.0, min(100.0, round((float) $value, 2)));
    }

    public function firstMonthRate(): float
    {
        return $this->setting('komisyonIlkAy', self::DEFAULT_FIRST_MONTH);
    }

    public function secondMonthRate(): float
    {
        return $this->setting('komisyonIkinciAy', self::DEFAULT_SECOND_MONTH);
    }

    /** 3. aydan itibaren sürekli uygulanan oran */
    public function baseRate(): float
    {
        return $this->setting('platformKomisyon', self::DEFAULT_BASE);
    }

    public function donationRate(): float
    {
        return $this->setting('bagisKomisyon', self::DEFAULT_DONATION);
    }

    /** Psikoloğun $at anındaki komisyon oranı (yüzde) */
    public function rateFor(?User $psychologist, $at = null): float
    {
        $approvedAt = $psychologist?->psychologist_approved_at;
        if (!$approvedAt) {
            return $this->baseRate();
        }

        $at = $at instanceof CarbonInterface ? $at : ($at ? Carbon::parse($at) : Carbon::now());
        $approved = Carbon::parse($approvedAt);

        // Tam ay farkı (takvim ayı, gün sayısı geride kalırsa bir eksik)
        $months = ($at->year - $approved->year) * 12 + ($at->month - $approved->month);
        if ($at->day < $approved->day) {
            $months--;
        }

        if ($months < 1) {
            return $this->firstMonthRate();
        }
        if ($months < 2) {
            return $this->secondMonthRate();
        }

        return $this->baseRate();
    }

    /** Arayüz/sözleşme için kademe özeti */
    public function schedule(?User $psychologist = null): array
    {
        return [
            'ilk_ay' => $this->firstMonthRate(),
            'ikinci_ay' => $this->secondMonthRate(),
            'normal' => $this->baseRate(),
            'bagis' => $this->donationRate(),
            'onay_tarihi' => $psychologist?->psychologist_approved_at
                ? Carbon::parse($psychologist->psychologist_approved_at)->toIso8601String()
                : null,
            'mevcut_oran' => $this->rateFor($psychologist),
        ];
    }

    /**
     * Elle para çekme için çekilebilir bakiye (sunucu tarafı doğrulaması).
     * YALNIZCA masa yöneticisi (oda/grup bağışı) gelirinden oluşur: seans kazançları PayTR pazaryeri üzerinden
     * her ayın belirlenen gününde otomatik ödenir, elle çekilmez (çift ödeme olmasın).
     *  net       = komisyon düşülmüş toplam bağış geliri
     *  withdrawn = bekleyen + onaylanan çekim talepleri (reddedilenler bakiyeden düşmez)
     */
    public function withdrawableBalance(User $user): array
    {
        $net = $this->donationNet($user);

        $withdrawn = (float) WithdrawalRequest::query()
            ->where('user_id', $user->id)
            ->whereIn('status', ['pending', 'approved'])
            ->get()
            ->sum(fn ($w) => (float) ($w->gross_amount ?? $w->amount));

        return [
            'net' => round($net, 2),
            'withdrawn' => round($withdrawn, 2),
            'available' => round(max(0.0, $net - $withdrawn), 2),
        ];
    }

    /** Oda/grup bağışlarından komisyon düşülmüş net gelir */
    public function donationNet(User $user): float
    {
        $donationRate = $this->donationRate();
        $donations = PaytrPaymentSession::query()
            ->where('psychologist_id', $user->id)
            ->where('payment_type', 'room_donation')
            ->where('status', 'paid')
            ->get()
            ->map(fn ($p) => (float) $p->amount_paid)
            ->merge(
                PremiumPayment::query()
                    ->where('status', 'paid')
                    ->where('plan_code', 'like', 'room_donation_%')
                    ->where('meta->room_owner_user_id', $user->id)
                    ->get()
                    ->map(fn ($p) => (float) $p->amount)
            );

        $net = 0.0;
        foreach ($donations as $amount) {
            $net += $amount - round($amount * $donationRate / 100, 2);
        }

        return round($net, 2);
    }

    /** 15.0 → "15", 7.5 → "7,5" (sözleşme metni için) */
    public function format(float $rate): string
    {
        return rtrim(rtrim(number_format($rate, 2, ',', ''), '0'), ',');
    }
}
