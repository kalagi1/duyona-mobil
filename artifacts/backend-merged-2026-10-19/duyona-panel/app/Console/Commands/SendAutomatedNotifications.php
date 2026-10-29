<?php

namespace App\Console\Commands;

use App\Models\UserDeviceToken;
use App\Models\UserNotificationPreference;
use App\Models\NotificationContent;
use App\Services\ExpoPushService;
use App\Services\NotificationPolicyService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

class SendAutomatedNotifications extends Command
{
    protected $signature = 'notifications:automate';
    protected $description = 'Psikoloji icerigi ve uygulamaya geri donus bildirimlerini kurallara gore gonderir';

    public function handle(ExpoPushService $push, NotificationPolicyService $policy): int
    {
        $sent = $this->psychology($push, $policy) + $this->reengagement($push, $policy);
        $this->info("{$sent} otomatik bildirim gonderildi.");
        return self::SUCCESS;
    }

    private function psychology(ExpoPushService $push, NotificationPolicyService $policy): int
    {
        $sent = 0;
        $content = NotificationContent::query()->where('is_active',true)
            ->where(fn($q)=>$q->whereNull('last_sent_at')->orWhere('last_sent_at','<',now()->subDays(7)))
            ->orderByRaw('last_sent_at IS NOT NULL')->orderBy('last_sent_at')->first();
        if (!$content) return 0;
        foreach (UserNotificationPreference::query()->where('push_enabled', true)->where('psychology_content_enabled', true)->cursor() as $pref) {
            if (!$this->localHour($pref->timezone, 12)) continue;
            $dedupe = 'psychology:'.$content->id.':'.$pref->user_id;
            if (!$policy->allows((int) $pref->user_id, 'psychology', $dedupe)) continue;
            $notification=$push->createNotification((int) $pref->user_id, $content->title, $content->body, [
                'type' => 'daily_psychology_content', 'screen_path' => $content->screen_path,
                'content_id' => $content->id,
            ], true, ['category'=>'psychology','dedupe_key'=>$dedupe]);
            if ($notification) $sent++;
        }
        if ($sent > 0) $content->update(['last_sent_at'=>now()]);
        return $sent;
    }

    private function reengagement(ExpoPushService $push, NotificationPolicyService $policy): int
    {
        $sent = 0;
        $lastActive = UserDeviceToken::query()->selectRaw('user_id, MAX(last_active_at) AS last_seen')
            ->whereNotNull('last_active_at')->groupBy('user_id')->get();
        $messages = [
            3 => 'Duyona’da yeni sohbetler var.',
            7 => 'Bu hafta hangi konuları konuşuyoruz?',
            14 => 'Hazır olduğunda buradayız. Yeni sohbetlere göz atabilirsin.',
            30 => 'Duyona’daki yenilikleri keşfetmek ister misin?',
        ];
        foreach ($lastActive as $row) {
            $days = Carbon::parse($row->last_seen)->diffInDays(now());
            if (!isset($messages[$days])) continue;
            $dedupe = "reengagement:{$days}:{$row->user_id}:".Carbon::parse($row->last_seen)->toDateString();
            if (!$policy->allows((int) $row->user_id, 'marketing', $dedupe)) continue;
            $notification=$push->createNotification((int) $row->user_id, 'Duyona seni bekliyor', $messages[$days], [
                'type' => 'reengagement', 'screen_path' => '/rooms',
            ], true, ['category'=>'marketing','dedupe_key'=>$dedupe]);
            if ($notification) $sent++;
        }
        return $sent;
    }

    private function localHour(string $timezone, int $hour): bool
    {
        try { return now($timezone)->hour === $hour; }
        catch (\Throwable) { return now('Europe/Istanbul')->hour === $hour; }
    }
}
