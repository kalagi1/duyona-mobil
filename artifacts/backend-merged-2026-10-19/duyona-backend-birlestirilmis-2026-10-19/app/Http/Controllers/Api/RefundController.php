<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MarketplacePayout;
use App\Models\PaytrPaymentSession;
use App\Models\RefundRequest;
use App\Models\UserNotification;
use App\Services\NetgsmSmsService;
use App\Services\PaytrService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class RefundController extends Controller
{
    private function adminAlertPhone(): string
    {
        return config('services.duyona.admin_phone', '05441558913');
    }

    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService,
        private readonly PaytrService $paytrService
    ) {
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    /**
     * Admin: Tüm geri ödeme taleplerini listele
     */
    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $refunds = RefundRequest::with([
            'user' => fn ($q) => $q->withTrashed(),
            'psychologist' => fn ($q) => $q->withTrashed(),
        ])
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (RefundRequest $r) => [
                'id' => $r->id,
                'kullanici' => ($r->user->name ?? 'Bilinmiyor') . ($r->user && $r->user->trashed() ? ' (silinmiş hesap)' : ''),
                'email' => $r->user->email ?? '',
                'psikolog' => ($r->psychologist->name ?? 'Bilinmiyor') . ($r->psychologist && $r->psychologist->trashed() ? ' (silinmiş hesap)' : ''),
                'profile_image' => ($r->user && $r->user->profile_image) ? 'storage/' . $r->user->profile_image : null,
                'avatar_url' => ($r->user && $r->user->avatar_url) ? 'storage/' . $r->user->avatar_url : null,
                'psychologist' => $r->psychologist ? [
                    'profile_image' => $r->psychologist->profile_image ? 'storage/' . $r->psychologist->profile_image : null,
                    'avatar_url' => $r->psychologist->avatar_url ? 'storage/' . $r->psychologist->avatar_url : null,
                ] : null,
                'tutar' => (float) $r->amount,
                'randevuTarih' => $r->appointment_date?->format('d M Y, H:i') ?? '-',
                'iptalTarih' => $r->cancelled_at?->format('d M Y') ?? '-',
                'talepTarih' => $r->created_at->format('d M Y'),
                'durum' => match ($r->status) {
                    'approved' => 'Onaylandı',
                    'rejected' => 'Reddedildi',
                    default => 'Beklemede',
                },
                'iptalSebebi' => $r->cancel_reason ?? '-',
                'seansTuru' => $r->session_type ?? '-',
                'seansNo' => $r->session_number ?? 1,
                'odemeTuru' => $r->payment_method ?? 'Kredi Kartı',
                'kartSon4' => $r->card_last4,
                'islemTarih' => $r->processed_at?->format('d M Y'),
                'redNedeni' => $r->reject_reason,
            ]);

        return response()->json($refunds);
    }

    /**
     * Admin: Talebi onayla
     */
    public function approve(Request $request, RefundRequest $refund)
    {
        $this->ensureAdmin($request);

        if ($refund->status !== 'pending') {
            return response()->json(['message' => 'Bu talep zaten işlenmiş.'], 422);
        }

        $payment = PaytrPaymentSession::query()
            ->where('appointment_id', $refund->appointment_id)
            ->where('status', 'paid')
            ->latest('id')
            ->first();

        if (!$payment) {
            return response()->json(['message' => 'Bu randevu için PayTR ödeme kaydı bulunamadı.'], 422);
        }

        $referenceNo = 'refund-' . $refund->id . '-' . now()->format('YmdHis');

        try {
            $refundResult = $this->paytrService->refundPayment($payment, (float) $refund->amount, $referenceNo);
        } catch (\Throwable $e) {
            $refund->update([
                'paytr_refund_reference_no' => $referenceNo,
                'paytr_refund_error' => $e->getMessage(),
            ]);

            return response()->json(['message' => 'PayTR iade işlemi başlatılamadı: ' . $e->getMessage()], 422);
        }

        $payoutWarning = null;

        DB::transaction(function () use ($request, $refund, $refundResult, &$payoutWarning) {
            // İade edilen seans için psikoloğa ödeme çıkmasın: bekleyen aktarımı iptal et.
            MarketplacePayout::query()
                ->where('appointment_id', $refund->appointment_id)
                ->whereIn('status', ['queued', 'failed'])
                ->update([
                    'status' => 'cancelled',
                    'failure_reason' => 'İade onaylandığı için aktarım iptal edildi (iade #' . $refund->id . ').',
                ]);

            // Aktarım zaten başlamış/tamamlanmışsa otomatik geri alınamaz → admin mahsup etmeli.
            $alreadyPaid = MarketplacePayout::query()
                ->where('appointment_id', $refund->appointment_id)
                ->whereIn('status', ['processing', 'transferred'])
                ->exists();
            if ($alreadyPaid) {
                $payoutWarning = 'Dikkat: Bu seans için psikoloğa ödeme zaten başlatılmış/aktarılmış. Tutarı psikoloğun sonraki hak edişinden mahsup etmeniz gerekir.';
                Log::warning('İade onaylandı ancak psikolog ödemesi zaten aktarılmış', ['refund_id' => $refund->id, 'appointment_id' => $refund->appointment_id]);
            }

            $refund->update([
                'status' => 'approved',
                'processed_by' => $request->user()->id,
                'processed_at' => Carbon::now(),
                'paytr_refund_reference_no' => $refundResult['request_payload']['reference_no'] ?? null,
                'paytr_refund_payload' => $refundResult['response_payload'] ?? null,
                'paytr_refund_error' => null,
                'paytr_refunded_at' => Carbon::now(),
            ]);

            if ($refund->appointment) {
                $refund->appointment->update([
                    'refund_amount' => $refund->amount,
                    'refund_status' => $refund->amount > 0 ? 'full_refunded' : 'none',
                ]);
            }
        });

        UserNotification::create([
            'user_id' => $refund->user_id,
            'title' => 'İade Talebiniz Onaylandı',
            'body' => '₺' . number_format($refund->amount, 2, ',', '.') . ' tutarındaki iade talebiniz onaylandı. PayTR iade işlemi başlatıldı ve ödemeniz bankanıza yansıyacaktır.',
            'data' => ['type' => 'refund_approved', 'refund_id' => $refund->id],
            'is_read' => false,
        ]);

        return response()->json([
            'message' => 'İade talebi onaylandı ve PayTR iade işlemi başlatıldı.' . ($payoutWarning ? ' ' . $payoutWarning : ''),
            'warning' => $payoutWarning,
        ]);
    }

    /**
     * Admin: Talebi reddet
     */
    public function reject(Request $request, RefundRequest $refund)
    {
        $this->ensureAdmin($request);

        if ($refund->status !== 'pending') {
            return response()->json(['message' => 'Bu talep zaten işlenmiş.'], 422);
        }

        $data = $request->validate([
            'reason' => 'required|string|max:500',
        ]);

        $refund->update([
            'status' => 'rejected',
            'reject_reason' => $data['reason'],
            'processed_by' => $request->user()->id,
            'processed_at' => Carbon::now(),
        ]);

        if ($refund->appointment) {
            $refund->appointment->update([
                'refund_status' => 'rejected',
            ]);
        }

        UserNotification::create([
            'user_id' => $refund->user_id,
            'title' => 'İade Talebiniz Reddedildi',
            'body' => '₺' . number_format($refund->amount, 2, ',', '.') . ' tutarındaki iade talebiniz reddedildi. Neden: ' . $data['reason'],
            'data' => ['type' => 'refund_rejected', 'refund_id' => $refund->id],
            'is_read' => false,
        ]);

        return response()->json(['message' => 'İade talebi reddedildi.']);
    }

    /**
     * Kullanıcı: Yeni iade talebi oluştur
     */
    public function store(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'appointment_id' => 'required|exists:appointments,id',
            'cancel_reason' => 'nullable|string|max:1000',
        ]);

        $appointment = \App\Models\Appointment::findOrFail($data['appointment_id']);

        if ((int) $appointment->client_user_id !== (int) $user->id) {
            return response()->json(['message' => 'Bu randevu size ait değil.'], 403);
        }

        $exists = RefundRequest::where('user_id', $user->id)
            ->where('appointment_id', $appointment->id)
            ->exists();

        if ($exists) {
            return response()->json(['message' => 'Bu randevu için zaten bir iade talebiniz var.'], 422);
        }

        $payment = PaytrPaymentSession::query()
            ->where('appointment_id', $appointment->id)
            ->where('status', 'paid')
            ->latest('id')
            ->first();

        if (!$payment) {
            return response()->json(['message' => 'Bu randevu için PayTR ödeme kaydı bulunamadı.'], 422);
        }

        $refundAmount = (float) ($payment->amount_paid ?? $payment->amount ?? 0);
        if ($refundAmount <= 0) {
            return response()->json(['message' => 'Bu randevu için iade edilecek geçerli bir ödeme bulunamadı.'], 422);
        }

        $refund = DB::transaction(function () use ($user, $appointment, $data, $refundAmount) {
            $refund = RefundRequest::create([
                'user_id' => $user->id,
                'appointment_id' => $appointment->id,
                'psychologist_id' => $appointment->user_id,
                'amount' => $refundAmount,
                'cancel_reason' => $data['cancel_reason'] ?? null,
                'appointment_date' => $appointment->date,
                'cancelled_at' => Carbon::now(),
                'payment_method' => 'Kredi Kartı',
                'status' => 'pending',
            ]);

            $appointment->update([
                'refund_amount' => $refundAmount,
                'refund_status' => 'full_pending',
            ]);

            return $refund;
        });

        UserNotification::create([
            'user_id' => $user->id,
            'title' => 'İade Talebiniz Oluşturuldu',
            'body' => '₺' . number_format($refundAmount, 2, ',', '.') . ' tutarındaki iade talebiniz oluşturuldu. Talebiniz admin onayından sonra işleme alınacaktır.',
            'data' => ['type' => 'refund_pending', 'refund_id' => $refund->id],
            'is_read' => false,
        ]);

        try {
            $tutar = number_format($refundAmount, 2, ',', '.');
            $ad = $user->name ?? 'Bilinmiyor';
            $tel = $user->phone ?? '-';
            $sebep = $data['cancel_reason'] ?? 'belirtilmedi';
            $sebep = mb_strlen($sebep) > 80 ? mb_substr($sebep, 0, 77) . '...' : $sebep;
            $msg = "Yeni iade talebi olustu. Ad: {$ad}, Tel: {$tel}, Tutar: {$tutar} TL, Sebep: {$sebep}. Duyona";
            $this->netgsmSmsService->sendMessage($this->adminAlertPhone(), $msg);
        } catch (\Throwable $e) {
            // SMS hatası akışı bozmasın
        }

        return response()->json([
            'id' => $refund->id,
            'message' => 'İade talebi oluşturuldu.',
            'status' => 'pending',
            'refund_amount' => $refundAmount,
        ], 201);
    }
}
