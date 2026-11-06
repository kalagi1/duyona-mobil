<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use App\Services\CommissionService;
use App\Models\WithdrawalRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class WithdrawalController extends Controller
{
    // Çekim sırasında ek kesinti YOK (komisyon seans ödemesinde zaten düşülüyor). Alanlar geriye uyumluluk için duruyor.
    private const DEDUCTION_RATE = 0.0;

    // Tek seferde talep edilebilecek en düşük tutar (ön yüzde de ₺1.000 olarak gösterilir)
    private const MIN_AMOUNT = 1000;

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    /**
     * Admin: Tüm para çekme taleplerini listele
     */
    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $withdrawals = WithdrawalRequest::with('user')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (WithdrawalRequest $w) => [
                'id' => $w->id,
                'ad' => $w->user->name ?? 'Bilinmiyor',
                'profile_image' => ($w->user && $w->user->profile_image) ? 'storage/' . $w->user->profile_image : null,
                'avatar_url' => ($w->user && $w->user->avatar_url) ? 'storage/' . $w->user->avatar_url : null,
                'rol' => match ($w->user->role ?? '') {
                    'psychologist' => 'Psikolog',
                    default => $w->user->is_room_manager_candidate ? 'Masa Yöneticisi' : 'Kullanıcı',
                },
                'tutar' => (float) $w->amount,
                'brutTutar' => (float) ($w->gross_amount ?? $w->amount),
                'kesinti' => (float) ($w->deduction_amount ?? 0),
                'kesintiOrani' => (float) ($w->deduction_rate ?? 0),
                'iban' => $w->iban,
                'banka' => $w->bank_name,
                'tarih' => $w->created_at->format('Y-m-d'),
                'durum' => match ($w->status) {
                    'approved' => 'onaylandi',
                    'rejected' => 'reddedildi',
                    default => 'beklemede',
                },
                'islemTarihi' => $w->processed_at?->format('Y-m-d'),
                'redNedeni' => $w->reject_reason,
            ]);

        return response()->json($withdrawals);
    }

    /**
     * Admin: Talebi onayla
     */
    public function approve(Request $request, WithdrawalRequest $withdrawal)
    {
        $this->ensureAdmin($request);

        if ($withdrawal->status !== 'pending') {
            return response()->json(['message' => 'Bu talep zaten işlenmiş.'], 422);
        }

        $withdrawal->update([
            'status' => 'approved',
            'processed_by' => $request->user()->id,
            'processed_at' => Carbon::now(),
        ]);

        UserNotification::create([
            'user_id' => $withdrawal->user_id,
            'title' => 'Para Çekme Talebi Onaylandı',
            'body' => '₺' . number_format($withdrawal->amount, 2, ',', '.') . ' tutarındaki çekim talebiniz onaylandı.',
            'data' => ['type' => 'withdrawal_approved', 'withdrawal_id' => $withdrawal->id],
            'is_read' => false,
        ]);

        return response()->json(['message' => 'Talep onaylandı.']);
    }

    /**
     * Admin: Talebi reddet
     */
    public function reject(Request $request, WithdrawalRequest $withdrawal)
    {
        $this->ensureAdmin($request);

        if ($withdrawal->status !== 'pending') {
            return response()->json(['message' => 'Bu talep zaten işlenmiş.'], 422);
        }

        $data = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        $withdrawal->update([
            'status' => 'rejected',
            'reject_reason' => $data['reason'] ?? null,
            'processed_by' => $request->user()->id,
            'processed_at' => Carbon::now(),
        ]);

        UserNotification::create([
            'user_id' => $withdrawal->user_id,
            'title' => 'Para Çekme Talebi Reddedildi',
            'body' => '₺' . number_format($withdrawal->amount, 2, ',', '.') . ' tutarındaki çekim talebiniz reddedildi.' . (!empty($data['reason']) ? ' Neden: ' . $data['reason'] : ''),
            'data' => ['type' => 'withdrawal_rejected', 'withdrawal_id' => $withdrawal->id],
            'is_read' => false,
        ]);

        return response()->json(['message' => 'Talep reddedildi.']);
    }

    /**
     * Psikolog/Masa Yöneticisi: Kendi taleplerini listele
     */
    public function myRequests(Request $request)
    {
        $user = $request->user();

        $withdrawals = WithdrawalRequest::where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (WithdrawalRequest $w) => [
                'id' => $w->id,
                'tutar' => (float) $w->amount,
                'iban' => $w->iban,
                'banka' => $w->bank_name,
                'tarih' => $w->created_at->format('Y-m-d'),
                'durum' => match ($w->status) {
                    'approved' => 'onaylandi',
                    'rejected' => 'reddedildi',
                    default => 'beklemede',
                },
                'islemTarihi' => $w->processed_at?->format('Y-m-d'),
                'redNedeni' => $w->reject_reason,
            ]);

        return response()->json($withdrawals);
    }

    /**
     * Psikolog/Masa Yöneticisi: Yeni çekim talebi oluştur
     */
    public function store(Request $request)
    {
        $user = $request->user();

        if (!in_array($user->role, ['psychologist']) && !$user->is_room_manager_candidate) {
            return response()->json(['message' => 'Bu işlem için yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'amount' => 'required|numeric|min:1',
            'bank_name' => 'nullable|string|max:255',
            'iban' => 'nullable|string|max:50',
        ]);

        $iban = $data['iban'] ?? $user->iban;
        $bankName = $data['bank_name'] ?? $user->iban_bank;

        if (empty($iban) || empty($bankName)) {
            return response()->json(['message' => 'IBAN ve banka bilgisi profil ayarlarından kaydedilmelidir.'], 422);
        }

        // Sunucu tarafı doğrulama: alt sınır ve çekilebilir bakiye (ön yüz kontrolü atlanarak yapılan isteklere karşı)
        $requested = round((float) $data['amount'], 2);
        if ($requested < self::MIN_AMOUNT) {
            return response()->json(['message' => 'Minimum çekim tutarı ₺' . number_format(self::MIN_AMOUNT, 0, ',', '.') . '.'], 422);
        }

        $balance = app(CommissionService::class)->withdrawableBalance($user);
        if ($requested > $balance['available'] + 0.005) {
            return response()->json([
                'message' => 'Çekilebilir masa yöneticisi (bağış) bakiyeniz ₺' . number_format($balance['available'], 2, ',', '.') . '. Daha fazlasını çekemezsiniz. (Seans kazançları her ay otomatik ödenir.)',
                'available' => $balance['available'],
            ], 422);
        }

        // Bekleyen talep kontrolü
        $pending = WithdrawalRequest::where('user_id', $user->id)
            ->where('status', 'pending')
            ->exists();

        if ($pending) {
            return response()->json(['message' => 'Zaten bekleyen bir talebiniz var.'], 422);
        }

        $gross = round((float) $data['amount'], 2);
        $deduction = round($gross * self::DEDUCTION_RATE, 2);
        $net = round($gross - $deduction, 2);

        $withdrawal = WithdrawalRequest::create([
            'user_id' => $user->id,
            'gross_amount' => $gross,
            'deduction_amount' => $deduction,
            'deduction_rate' => self::DEDUCTION_RATE,
            'amount' => $net,
            'bank_name' => $bankName,
            'iban' => $iban,
        ]);

        return response()->json([
            'id' => $withdrawal->id,
            'gross_amount' => $gross,
            'deduction_amount' => $deduction,
            'amount' => $net,
            'message' => 'Çekim talebi oluşturuldu. Hesabınıza geçecek net tutar: ₺' . number_format($net, 2, ',', '.'),
        ], 201);
    }
}
