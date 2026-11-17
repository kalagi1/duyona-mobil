<?php

namespace App\Console\Commands;

use Agence104\LiveKit\RoomServiceClient;
use App\Models\LivekitSetting;
use App\Models\Room;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class CloseStaleRoomsCommand extends Command
{
    protected $signature = 'rooms:close-stale {--grace=300 : Owner absent timeout in seconds} {--chunk=100 : Batch size for active rooms}';

    protected $description = 'Closes active rooms when the room owner has been absent beyond timeout.';

    public function handle(): int
    {
        app(\App\Services\DemoLiveRoomService::class)->closeExpired();
        $grace = max(1, (int) $this->option('grace'));
        $chunk = max(10, (int) $this->option('chunk'));
        $now = now();

        $client = $this->makeLivekitClient();

        $checked = 0;
        $closed = 0;
        $markedAbsent = 0;
        $restored = 0;

        Room::query()
            ->where('is_ended', false)
            ->orderBy('id')
            ->chunkById($chunk, function ($rooms) use (&$checked, &$closed, &$markedAbsent, &$restored, $client, $grace, $now) {
                foreach ($rooms as $room) {
                    if ($room->isAwaitingScheduledStart() || $room->isOpenDemoRoom()) {
                        continue;
                    }
                    $checked++;

                    $ownerPresent = $this->resolveOwnerPresence($room, $client);

                    // A failed presence lookup is not evidence that the owner left.
                    if ($ownerPresent === null) {
                        continue;
                    }

                    if ($ownerPresent === true) {
                        if ($room->owner_left_at !== null) {
                            $room->owner_left_at = null;
                            $room->save();
                            $restored++;
                        }
                        continue;
                    }

                    if ($room->owner_left_at === null) {
                        $fallbackStart = $now->copy();
                        if ($room->created_at instanceof Carbon && $room->created_at->lte($now->copy()->subSeconds($grace))) {
                            // Legacy active rooms with missing owner should be closed on first cron pass.
                            $fallbackStart = $now->copy()->subSeconds($grace + 1);
                        }

                        $room->owner_left_at = $fallbackStart;
                        $room->save();
                        $markedAbsent++;
                    }

                    $elapsed = $now->getTimestamp() - $room->owner_left_at->getTimestamp();
                    if ($elapsed < $grace) {
                        continue;
                    }

                    $room->is_ended = true;
                    $room->ended_reason = 'owner_absent_timeout';
                    $room->save();
                    $closed++;

                    $this->cleanupRoomCaches($room->room_id);

                    if ($client) {
                        try {
                            $client->deleteRoom($room->room_id);
                        } catch (\Throwable $e) {
                            // No-op: DB state is authoritative.
                        }
                    }
                }
            });

        $this->info("rooms:close-stale checked={$checked} closed={$closed} marked_absent={$markedAbsent} restored={$restored}");

        return self::SUCCESS;
    }

    private function resolveOwnerPresence(Room $room, ?RoomServiceClient $client): ?bool
    {
        if (!$client) {
            return null;
        }

        try {
            $participants = $client->listParticipants($room->room_id)->getParticipants();

            return collect($participants)->contains(function ($participant) use ($room) {
                $identity = method_exists($participant, 'getIdentity') ? (string) $participant->getIdentity() : null;
                return $identity !== null && $identity === (string) $room->user_id;
            });
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function cleanupRoomCaches(string $roomId): void
    {
        Cache::forget('room_count:' . $roomId);
        Cache::forget('room_avatars:v2:' . $roomId);
    }

    private function makeLivekitClient(): ?RoomServiceClient
    {
        $settings = LivekitSetting::first();
        if (!$settings) {
            return null;
        }

        $apiUrl = $this->resolveLivekitApiUrl($settings->ws_url);
        if (!$apiUrl) {
            return null;
        }

        try {
            return new RoomServiceClient($apiUrl, $settings->api_key, $settings->api_secret);
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function resolveLivekitApiUrl(?string $wsUrl): ?string
    {
        if (!$wsUrl) {
            return null;
        }

        if (str_starts_with($wsUrl, 'wss://')) {
            return 'https://' . substr($wsUrl, 6);
        }

        if (str_starts_with($wsUrl, 'ws://')) {
            return 'http://' . substr($wsUrl, 5);
        }

        if (str_starts_with($wsUrl, 'https://') || str_starts_with($wsUrl, 'http://')) {
            return $wsUrl;
        }

        return null;
    }
}
