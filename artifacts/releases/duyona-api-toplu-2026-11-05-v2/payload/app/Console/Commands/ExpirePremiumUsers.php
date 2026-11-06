<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

class ExpirePremiumUsers extends Command
{
    protected $signature = 'premium:expire';
    protected $description = 'Premium suresi dolan kullanicilarin is_premium isaretini kapatir (premium_until gecmis olanlar)';

    public function handle(): int
    {
        $count = User::query()
            ->where('is_premium', true)
            ->whereNotNull('premium_until')
            ->where('premium_until', '<', now())
            ->update(['is_premium' => false]);

        $this->info("Suresi dolan premium: {$count}");

        return self::SUCCESS;
    }
}
