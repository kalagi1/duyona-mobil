<?php

namespace App\Services;

use App\Models\Appointment;
use App\Models\MarketplacePayout;
use App\Models\PaytrPaymentSession;
use App\Models\SiteSetting;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use RuntimeException;

class MarketplacePayoutService
{
    public function __construct(
        private readonly PaytrService $paytrService,
    ) {
    }

    public function queueAppointmentPayout(Appointment $appointment): ?MarketplacePayout
    {
        $existingPayout = MarketplacePayout::query()
            ->where('appointment_id', $appointment->id)
            ->first();

        if ($existingPayout && in_array($existingPayout->status, ['queued', 'processing', 'transferred'], true)) {
            return $existingPayout;
        }

        $paymentSession = PaytrPaymentSession::query()
            ->where('appointment_id', $appointment->id)
            ->where('payment_type', 'appointment')
            ->where('status', 'paid')
            ->latest('id')
            ->first();

        if (!$paymentSession) {
            return null;
        }

        $psychologist = $appointment->psychologist ?: User::query()->find($appointment->user_id);
        if (!$psychologist) {
            throw new RuntimeException('Psikolog bulunamadı.');
        }

        $transferIban = $this->normalizeIban($psychologist->iban);
        if ($transferIban === '') {
            throw new RuntimeException('Psikolog için IBAN tanımlı değil.');
        }

        $grossAmount = round((float) ($paymentSession->amount_paid ?? $paymentSession->amount ?? 0), 2);
        if ($grossAmount <= 0) {
            throw new RuntimeException('Aktarılacak ödeme tutarı bulunamadı.');
        }

        // Kademeli komisyon: oran, ödemenin yapıldığı tarihe ve psikoloğun onay tarihine göre belirlenir
        $commissionRate = app(\App\Services\CommissionService::class)->rateFor($psychologist, $paymentSession->paid_at ?? now());
        $stopajRate = $this->stopajRate();
        $commissionAmount = round($grossAmount * ($commissionRate / 100), 2);
        $stopajAmount = round($grossAmount * ($stopajRate / 100), 2);
        $netAmount = round($grossAmount - $commissionAmount - $stopajAmount, 2);

        if ($netAmount <= 0) {
            throw new RuntimeException('Net aktarım tutarı sıfır veya negatif olamaz.');
        }

        return MarketplacePayout::query()->updateOrCreate(
            [
                'appointment_id' => $appointment->id,
            ],
            [
                'paytr_payment_session_id' => $paymentSession->id,
                'psychologist_id' => $appointment->user_id,
                'client_user_id' => $appointment->client_user_id,
                'merchant_oid' => $paymentSession->merchant_oid,
                'trans_id' => $this->buildTransId($appointment, $paymentSession),
                'gross_amount' => $grossAmount,
                'commission_rate' => $commissionRate,
                'commission_amount' => $commissionAmount,
                'stopaj_rate' => $stopajRate,
                'stopaj_amount' => $stopajAmount,
                'net_amount' => $netAmount,
                'currency' => $paymentSession->currency ?: 'TL',
                'transfer_name' => trim((string) ($psychologist->iban_name ?: $psychologist->name ?: 'Psikolog')),
                'transfer_iban' => $transferIban,
                'eligible_at' => $this->resolveEligibleAt($paymentSession, $appointment),
                'status' => 'queued',
                'failure_reason' => null,
                'paytr_reference' => null,
                'paytr_response' => null,
                'transferred_at' => null,
            ]
        );
    }

    private function settingValue(string $key, ?string $default = null): ?string
    {
        $value = SiteSetting::query()->where('key', $key)->value('value');

        return ($value === null || trim((string) $value) === '') ? $default : (string) $value;
    }

    /** Aylık toplu ödeme modu (varsayılan KAPALI: PayTR pazaryeri yetkisi doğrulanmadan açılmamalı) */
    public function monthlyPayoutEnabled(): bool
    {
        return in_array(strtolower((string) $this->settingValue('aylikOdemeAktif', '0')), ['1', 'true', 'on', 'yes'], true);
    }

    public function monthlyPayoutDay(): int
    {
        return max(1, min(28, (int) $this->settingValue('aylikOdemeGunu', '5')));
    }

    public function monthlyPayoutMinAmount(): float
    {
        return max(0.0, round((float) $this->settingValue('aylikOdemeMinTutar', '1000'), 2));
    }

    /** Psikoloğun ekranında gösterilecek "sonraki ödeme" bilgisi */
    public function monthlyPayoutInfo(User $user): array
    {
        $day = $this->monthlyPayoutDay();
        $next = now()->copy()->startOfDay()->setDay($day);
        if ($next->lt(now()->startOfDay())) {
            $next = now()->copy()->startOfDay()->addMonthNoOverflow()->setDay($day);
        }

        $pending = (float) MarketplacePayout::query()
            ->where('psychologist_id', $user->id)
            ->whereIn('status', ['queued', 'failed'])
            ->sum('net_amount');
        $min = $this->monthlyPayoutMinAmount();

        return [
            'aktif' => $this->monthlyPayoutEnabled(),
            'gun' => $day,
            'min_tutar' => $min,
            'sonraki_tarih' => $next->toDateString(),
            'bekleyen_tutar' => round($pending, 2),
            'minimum_tamam' => $pending >= $min,
        ];
    }

    public function processDuePayouts(): array
    {
        $processed = 0;
        $succeeded = 0;
        $failed = 0;

        // Aylık toplu ödeme modu: yalnızca ayın belirlenen gününde çalışır; psikoloğun hak ettiği
        // toplam tutar minimum tutarın altındaysa bir sonraki aya devreder (para kaybolmaz).
        $allowedPsychologistIds = null;
        if ($this->monthlyPayoutEnabled()) {
            if ((int) now()->day !== $this->monthlyPayoutDay()) {
                return ['processed' => 0, 'succeeded' => 0, 'failed' => 0, 'skipped' => 'ödeme günü değil'];
            }

            $allowedPsychologistIds = MarketplacePayout::query()
                ->whereIn('status', ['queued', 'failed'])
                ->where(function ($query) {
                    $query->whereNull('eligible_at')
                        ->orWhere('eligible_at', '<=', now());
                })
                ->groupBy('psychologist_id')
                ->havingRaw('SUM(net_amount) >= ?', [$this->monthlyPayoutMinAmount()])
                ->pluck('psychologist_id')
                ->all();
        }

        MarketplacePayout::query()
            ->with(['paymentSession', 'appointment', 'psychologist'])
            ->whereIn('status', ['queued', 'failed'])
            ->when($allowedPsychologistIds !== null, fn ($query) => $query->whereIn('psychologist_id', $allowedPsychologistIds))
            ->where(function ($query) {
                $query->whereNull('eligible_at')
                    ->orWhere('eligible_at', '<=', now());
            })
            ->orderBy('eligible_at')
            ->orderBy('id')
            ->chunkById(50, function ($payouts) use (&$processed, &$succeeded, &$failed) {
                foreach ($payouts as $payout) {
                    $processed++;

                    try {
                        $this->processSinglePayout($payout);
                        $succeeded++;
                    } catch (\Throwable $exception) {
                        $payout->update([
                            'status' => 'failed',
                            'attempts' => (int) $payout->attempts + 1,
                            'failure_reason' => $exception->getMessage(),
                        ]);
                        $failed++;
                    }
                }
            });

        return compact('processed', 'succeeded', 'failed');
    }

    public function processSinglePayout(MarketplacePayout $payout): MarketplacePayout
    {
        $payout->loadMissing(['paymentSession', 'appointment', 'psychologist']);

        $paymentSession = $payout->paymentSession;
        if (!$paymentSession || $paymentSession->status !== 'paid') {
            throw new RuntimeException('Ödeme oturumu paid durumda değil.');
        }

        $appointment = $payout->appointment;
        if (!$appointment || !$appointment->completed_by_client_confirmed_at) {
            throw new RuntimeException('Seans danışan tarafından henüz onaylanmamış.');
        }

        $psychologist = $payout->psychologist;
        if (!$psychologist) {
            throw new RuntimeException('Psikolog bilgisi bulunamadı.');
        }

        $transferIban = $this->normalizeIban($psychologist->iban ?: $payout->transfer_iban);
        if ($transferIban === '') {
            throw new RuntimeException('Psikolog için geçerli IBAN bulunamadı.');
        }

        $transferName = trim((string) ($psychologist->iban_name ?: $psychologist->name ?: $payout->transfer_name));
        if ($transferName === '') {
            throw new RuntimeException('Transfer için alıcı adı bulunamadı.');
        }

        $result = $this->paytrService->createPlatformTransfer([
            'merchant_oid' => (string) $paymentSession->merchant_oid,
            'trans_id' => (string) $payout->trans_id,
            'submerchant_amount' => (float) $payout->net_amount,
            'total_amount' => (float) ($paymentSession->amount_paid ?? $payout->gross_amount),
            'transfer_name' => $transferName,
            'transfer_iban' => $transferIban,
        ]);

        $payout->update([
            'status' => 'processing',
            'attempts' => (int) $payout->attempts + 1,
            'transfer_name' => $transferName,
            'transfer_iban' => $transferIban,
            'paytr_reference' => $result['reference'] ?? null,
            'paytr_response' => $result,
            'failure_reason' => null,
            'transferred_at' => null,
        ]);

        return $payout->fresh();
    }

    private function buildTransId(Appointment $appointment, PaytrPaymentSession $session): string
    {
        return Str::upper(Str::limit('APT' . $appointment->id . 'P' . $session->id, 60, ''));
    }

    private function resolveEligibleAt(PaytrPaymentSession $paymentSession, Appointment $appointment): Carbon
    {
        $paidAt = $paymentSession->paid_at ?: now();
        $completedAt = $appointment->completed_by_client_confirmed_at ?: now();
        $nextBusinessMoment = $paidAt->copy()->addDay()->setTime(9, 0, 0);

        return $completedAt->greaterThan($nextBusinessMoment)
            ? $completedAt->copy()->addMinute()
            : $nextBusinessMoment;
    }

    private function normalizeIban(?string $iban): string
    {
        return strtoupper(preg_replace('/\s+/', '', trim((string) $iban)));
    }

    private function commissionRate(): float
    {
        return round((float) (SiteSetting::query()->where('key', 'platformKomisyon')->value('value') ?? 20), 2);
    }

    private function stopajRate(): float
    {
        return round((float) (SiteSetting::query()->where('key', 'pazaryeriStopaj')->value('value') ?? 0), 2);
    }
}
