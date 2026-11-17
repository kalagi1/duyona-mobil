<?php

namespace App\Services;

use App\Models\UserDeviceToken;
use App\Models\UserNotification;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ExpoPushService
{
    public function createNotification(int $userId, string $title, string $body, array $data = [], bool $push = true, array $options = []): ?UserNotification
    {
        if ($push) {
            $category=(string)($options['category']??$this->inferCategory($data));
            $dedupeKey=isset($options['dedupe_key'])?(string)$options['dedupe_key']:null;
            $critical=(bool)($options['critical']??in_array($category,['message','room_reminder','service'],true));
            if (!app(NotificationPolicyService::class)->allows($userId,$category,$dedupeKey,$critical)) return null;
        }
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

    public function sendPushToUser(int $userId, string $title, string $body, array $data = [], bool $includeActiveDevices = false, array $options = []): ?int
    {
        $category = (string) ($options['category'] ?? $this->inferCategory($data));
        $dedupeKey = isset($options['dedupe_key']) ? (string) $options['dedupe_key'] : null;
        if (!$dedupeKey && $category === 'social' && !empty($data['post_id'])) {
            $dedupeKey = 'social:'.($data['type'] ?? 'event').':'.$data['post_id'].':'.now()->format('YmdH');
        }
        $critical = (bool) ($options['critical'] ?? in_array($category, ['message', 'room_reminder', 'service'], true));
        $policy = app(NotificationPolicyService::class);
        if (!$policy->allows($userId, $category, $dedupeKey, $critical)) return 0;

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
            return 0;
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
            $accepted = $this->dispatchMessages($messages);
            if ($accepted > 0) {
                $policy->record($userId, $category, $dedupeKey, $options['source'] ?? []);
            }
            return $accepted;
        } catch (\Throwable $e) {
            Log::warning('Push dispatch failed', ['exception' => get_class($e)]);
            return 0;
        }
    }

    public function dispatchMessages(array $messages): int
    {
        $expo = [];
        $accepted = 0;
        $firebase = app(FirebasePushService::class);
        foreach ($messages as $message) {
            if (FirebasePushService::isToken($message['to'])) {
                $result = $firebase->send($message);
                $accepted += (int) ($result['status'] === 'provider');
                if (isset($result['error'])) {
                    Log::warning('Android push not confirmed', ['code' => $result['error']]);
                }
            } elseif (self::isExpoToken($message['to'])) {
                $expo[] = $message;
            }
        }

        foreach (array_chunk($expo, 100) as $batch) {
            try {
                $response = Http::acceptJson()->asJson()->connectTimeout(5)->timeout(15)
                    ->post('https://exp.host/--/api/v2/push/send', $batch);
            } catch (ConnectionException) {
                Log::warning('Expo push connection failed');
                continue;
            }
            $tickets = $response->json('data');
            if (!$response->successful() || !is_array($tickets)) {
                Log::warning('Expo push not confirmed', ['status' => $response->status()]);
                continue;
            }

            foreach ($tickets as $index => $ticket) {
                $accepted += (int) (($ticket['status'] ?? null) === 'ok');
                if (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered' && isset($batch[$index])) {
                    UserDeviceToken::query()->where('expo_push_token', $batch[$index]['to'])->delete();
                }
            }
        }

        return $accepted;
    }

    public static function isExpoToken(string $token): bool
    {
        return preg_match('/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/D', $token) === 1;
    }

    private function inferCategory(array $data): string
    {
        $type = strtolower((string) ($data['type'] ?? $data['notification_type'] ?? ''));
        if (str_contains($type, 'message') || str_contains($type, 'direct')) return 'message';
        if (str_contains($type, 'room') && str_contains($type, 'reminder')) return 'room_reminder';
        if (str_contains($type, 'room')) return 'room';
        if (str_contains($type, 'psychology') || str_contains($type, 'daily_content')) return 'psychology';
        if (str_contains($type, 'web_info')) return 'web_info';
        if (str_contains($type, 'campaign') || str_contains($type, 'announcement') || str_contains($type, 'reengagement')) return 'marketing';
        if (str_contains($type, 'like') || str_contains($type, 'comment') || str_contains($type, 'follow') || str_contains($type, 'mention')) return 'social';
        return 'service';
    }
}
