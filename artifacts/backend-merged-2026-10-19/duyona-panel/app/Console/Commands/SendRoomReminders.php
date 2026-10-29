<?php

namespace App\Console\Commands;

use App\Models\Room;
use App\Models\RoomJoinRequest;
use App\Models\RoomReminder;
use App\Services\ExpoPushService;
use App\Services\NotificationPolicyService;
use Illuminate\Console\Command;

class SendRoomReminders extends Command
{
    protected $signature = 'rooms:send-reminders';
    protected $description = 'Planlanan grup sohbetleri icin 24 saat, 15 dakika ve baslangic bildirimlerini gonderir';

    public function handle(ExpoPushService $push, NotificationPolicyService $policy): int
    {
        $rooms = Room::query()
            ->where('room_mode', 'planned')->where('is_ended', false)
            ->whereBetween('scheduled_at', [now()->subMinutes(2), now()->addHours(25)])
            ->get();

        $sent = 0;
        foreach ($rooms as $room) {
            $scope = $this->scope($room);
            if (!$scope) continue;
            $userIds = RoomReminder::query()->where('room_id', $room->id)->pluck('user_id')
                ->merge(RoomJoinRequest::query()->where('room_id', $room->id)->where('status', 'approved')->pluck('requester_id'))
                ->push($room->user_id)->unique()->map(fn ($id) => (int) $id);

            foreach ($userIds as $userId) {
                $dedupe = "room:{$room->id}:{$scope['key']}:{$userId}";
                if (!$policy->allows($userId, 'room_reminder', $dedupe, true)) continue;
                $notification=$push->createNotification($userId, $scope['title'], $this->body($scope['key'], $room->room_title), [
                    'type' => $scope['type'], 'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    'scheduled_at' => optional($room->scheduled_at)->toIso8601String(),
                ], true, [
                    'category' => 'room_reminder', 'critical' => true,
                    'dedupe_key' => $dedupe, 'channelId' => 'reminders',
                    'source' => ['type' => 'room', 'id' => $room->id],
                ]);
                if ($notification) $sent++;
            }
        }

        $this->info("{$sent} grup sohbeti bildirimi gonderildi.");
        return self::SUCCESS;
    }

    private function scope(Room $room): ?array
    {
        $seconds = now()->diffInSeconds($room->scheduled_at, false);
        if ($seconds >= 86340 && $seconds <= 86460) return ['key'=>'24h','title'=>'Yarın grup sohbetimizde buluşuyoruz','type'=>'room_reminder_24h'];
        if ($seconds >= 840 && $seconds <= 960) return ['key'=>'15m','title'=>'Sohbetimize 15 dakika kaldı','type'=>'room_reminder_15m'];
        if ($seconds >= -120 && $seconds <= 60) return ['key'=>'started','title'=>'Grup sohbeti başladı','type'=>'room_started'];
        return null;
    }

    private function body(string $scope, string $title): string
    {
        return $scope === 'started'
            ? "{$title} başladı. Şimdi katılabilirsin."
            : "{$title} için yerini ve saatini kontrol edebilirsin.";
    }
}
