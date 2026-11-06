<?php

namespace App\Console\Commands;

use App\Models\NotificationCampaign;
use App\Models\UserDeviceToken;
use App\Services\ExpoPushService;
use App\Services\PushCampaignService;
use Illuminate\Console\Command;

class SendScheduledCampaigns extends Command
{
    protected $signature = 'notifications:send-campaigns';
    protected $description = 'Zamani gelen bildirim kampanyalarini tercih ve izin kurallariyla gonderir';

    public function handle(ExpoPushService $push): int
    {
        NotificationCampaign::query()->where('status','scheduled')->where('scheduled_at','<=',now())
            ->orderBy('scheduled_at')->each(function (NotificationCampaign $campaign) use ($push) {
                $campaign->update(['status'=>'sending','started_at'=>now()]);
                $userIds = $this->audienceUserIds($campaign);
                $sent = 0; $failed = 0;
                foreach ($userIds as $userId) {
                    try {
                        $data = ['type'=>'notification_campaign','campaign_id'=>$campaign->id];
                        if ($campaign->target_type === 'web') $data['web_url'] = $campaign->target_value;
                        elseif ($campaign->target_value) $data['screen_path'] = $campaign->target_value;
                        $notification=$push->createNotification((int)$userId,$campaign->title,$campaign->body,$data,true,[
                            'include_active_devices'=>true,
                            'category'=>$campaign->category,
                            'dedupe_key'=>"campaign:{$campaign->id}:{$userId}",
                            'source'=>['type'=>'campaign'],
                        ]);
                        if ($notification) $sent++;
                    } catch (\Throwable) { $failed++; }
                }
                $campaign->update(['status'=>'completed','sent_count'=>$sent,'failed_count'=>$failed,'completed_at'=>now()]);
            });
        return self::SUCCESS;
    }

    /**
     * Kampanya hedef kitlesine gore bildirim gidecek kullanici id'leri (cihazi olan hesaplar).
     * test: yonetici | psychologists / room_managers / users: PushCampaignService::segmentUserIds | digerleri: herkes
     */
    private function audienceUserIds(NotificationCampaign $campaign)
    {
        if ($campaign->audience === 'test') {
            return collect([(int) $campaign->admin_id]);
        }

        $query = UserDeviceToken::query();

        if (in_array($campaign->audience, ['psychologists', 'room_managers', 'users'], true)) {
            $query->whereIn('user_id', app(PushCampaignService::class)->segmentUserIds($campaign->audience));
        }

        return $query->distinct()->pluck('user_id');
    }
}
