<?php

namespace App\Console\Commands;

use App\Services\MarketplacePayoutService;
use Illuminate\Console\Command;

class ProcessMarketplacePayouts extends Command
{
    protected $signature = 'paytr:process-marketplace-payouts';

    protected $description = 'Tamamlanan seanslar için PayTR pazaryeri aktarimlarini işler';

    public function handle(MarketplacePayoutService $marketplacePayoutService): int
    {
        $summary = $marketplacePayoutService->processDuePayouts();

        $this->info('Payout job tamamlandı.');
        $this->line('İşlenen: ' . ($summary['processed'] ?? 0));
        $this->line('Başarılı: ' . ($summary['succeeded'] ?? 0));
        $this->line('Hatalı: ' . ($summary['failed'] ?? 0));

        return self::SUCCESS;
    }
}
