<?php

namespace App\Services;

use App\Models\UserDeviceToken;
use App\Models\UserNotification;
use Illuminate\Support\Facades\Http;

class ExpoPushService
{
    public function createNotification(int $userId, string $title, string $body, array $data = [], bool $push = true, array $options = []): UserNotification
    {
        $notification = UserNotification::query()->create([
            'user_id' => $userId,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'is_read' => false,
        ]);

        if ($push) {
            $this->sendPushToUser($userId, $title, $body, $data, $options['include_active_devices'] ?? false, $options);
        }

        return $notification;
    }

    public function sendPushToUser(int $userId, string $title, string $body, array $data = [], bool $includeActiveDevices = false, array $options = []): void
    {
        $query = UserDeviceToken::query()->where('user_id', $userId);

        if (!$includeActiveDevices) {
            $query->where(function ($q) {
                $q->whereNull('app_state')
                    ->orWhere('app_state', '!=', 'active')
                    ->orWhereNull('last_active_at')
                    ->orWhere('last_active_at', '<', now()->subSeconds(90));
            });
        }

        $tokens = $query->pluck('expo_push_token')
            ->filter()
            ->unique()
            ->values()
            ->all();

        if (count($tokens) === 0) {
            return;
        }

        $messages = array_map(fn ($token) => array_filter([
            'to' => $token,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'sound' => 'default',
            'priority' => 'high',
            'categoryId' => $options['categoryId'] ?? null,
            'channelId' => $options['channelId'] ?? null,
        ], fn ($value) => $value !== null), $tokens);

        try {
            Http::withHeaders([
                'Content-Type' => 'application/json',
            ])->post('https://exp.host/--/api/v2/push/send', $messages);
        } catch (\Throwable $e) {
            // DB bildirimi kayitli oldugu icin push hatasini sessiz gec.
        }
    }
}
