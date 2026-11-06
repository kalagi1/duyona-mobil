<?php

namespace App\Console\Commands;

use App\Models\Appointment;
use App\Services\MarketplacePayoutService;
use Illuminate\Console\Command;

/**
 * Psikolog seansi tamamladiktan sonra danisan 3 gun icinde onaylamaz/itiraz
 * etmezse seansi otomatik onaylar ve psikolog odemesini kuyruga alir.
 * Boylece danisan uygulamayi hic acmasa bile psikolog magdur olmaz.
 */
class AutoConfirmAppointments extends Command
{
    protected $signature = 'appointments:auto-confirm {--days=3}';

    protected $description = 'Danışan onaylamayan tamamlanmış seansları otomatik onaylar (payout kuyruğu)';

    public function handle(MarketplacePayoutService $marketplacePayoutService): int
    {
        $days = max(1, (int) $this->option('days'));
        $threshold = now()->subDays($days);

        $appointments = Appointment::query()
            ->whereNotNull('completed_by_psychologist_at')
            ->whereNull('completed_by_client_confirmed_at')
            ->where('completed_by_psychologist_at', '<=', $threshold)
            ->where('status', '!=', 'cancelled')
            ->get();

        $confirmed = 0;
        foreach ($appointments as $appointment) {
            $appointment->update(['completed_by_client_confirmed_at' => now()]);
            try {
                $marketplacePayoutService->queueAppointmentPayout(
                    $appointment->fresh(['psychologist'])
                );
                $confirmed++;
            } catch (\Throwable $exception) {
                \Log::warning('Auto-confirm payout kuyruğu başarısız', [
                    'appointment_id' => $appointment->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        $this->info("Otomatik onaylanan seans: {$confirmed}");

        return self::SUCCESS;
    }
}
