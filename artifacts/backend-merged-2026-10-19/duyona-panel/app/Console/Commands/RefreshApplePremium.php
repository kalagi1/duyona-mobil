<?php
namespace App\Console\Commands;
use App\Models\User;
use App\Services\ApplePremiumService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\{DB, Log};
use Throwable;
class RefreshApplePremium extends Command
{
    protected $signature = 'premium:refresh-apple {--limit=100}';
    protected $description = 'Refresh known Apple subscriptions using App Store Server API';
    public function handle(ApplePremiumService $apple): int
    {
        if (!$apple->configured()) { $this->error('Apple server keys are missing.'); return self::FAILURE; }
        $rows = DB::table('apple_premium_subscriptions')->where('active',true)->orderBy('verified_at')->limit(max(1,min(1000,(int)$this->option('limit'))))->get();
        $failed = 0;
        foreach ($rows as $row) try {
            if ($user = User::find($row->user_id)) $apple->persist($user,$apple->status($row->original_transaction_id,$row->environment));
        } catch (Throwable $e) { $failed++; Log::warning('Apple scheduled sync failed',['subscription_id'=>$row->id,'exception'=>get_class($e)]); }
        $this->info('Apple subscriptions checked: '.$rows->count().'; failed: '.$failed);
        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
