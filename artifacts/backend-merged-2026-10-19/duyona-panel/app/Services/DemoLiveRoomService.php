<?php
namespace App\Services;

use Agence104\LiveKit\RoomServiceClient;
use App\Models\LivekitSetting;
use App\Models\Room;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class DemoLiveRoomService
{
    public function closeExpired(): void
    {
        Room::query()->where('room_id', 'like', 'demo-live-%')
            ->where('created_at', '<=', now()->subMinutes(20))
            ->where(function ($query) {
                $query->where('is_ended', false)->orWhere('ended_reason', 'demo_timeout');
            })->each(fn (Room $room) => $this->expire($room));
    }

    public function expire(Room $room): void
    {
        if (!$room->isDemoRoom() || !$room->demoExpiresAt() || $room->demoExpiresAt()->isFuture()) return;
        if (!$room->is_ended) {
            $room->forceFill(['is_ended' => true, 'ended_reason' => 'demo_timeout', 'owner_left_at' => null])->save();
        }
        Cache::forget('room_count:'.$room->room_id);
        Cache::forget('room_avatars:v2:'.$room->room_id);
        $key = 'demo_room_deleted:'.$room->room_id;
        if (Cache::has($key)) return;
        try {
            $settings = LivekitSetting::first();
            if (!$settings) return;
            $url = preg_replace('/^ws(s?):\/\//', 'http$1://', $settings->ws_url);
            (new RoomServiceClient($url, $settings->api_key, $settings->api_secret))->deleteRoom($room->room_id);
            Cache::put($key, true, now()->addDay());
        } catch (\Throwable $e) {
            // The next scheduler/request pass retries the media disconnect.
            Log::warning('Demo room media cleanup failed', ['room_id' => $room->room_id]);
        }
    }
}
