<?php

namespace App\Services;

use App\Models\NotificationDispatch;
use App\Models\UserNotificationPreference;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Schema;

class NotificationPolicyService
{
    private const PREF_FIELDS = [
        'message' => 'messages_enabled',
        'social' => 'social_enabled',
        'room' => 'rooms_enabled',
        'room_reminder' => 'room_reminders_enabled',
        'psychology' => 'psychology_content_enabled',
        'marketing' => 'marketing_enabled',
        'web_info' => 'web_info_enabled',
    ];

    public function allows(int $userId, string $category, ?string $dedupeKey = null, bool $critical = false): bool
    {
        if (!Schema::hasTable('user_notification_preferences')) return true;
        $preference = UserNotificationPreference::query()->where('user_id', $userId)->first();
        if ($preference && !$preference->push_enabled) return false;

        $field = self::PREF_FIELDS[$category] ?? null;
        if ($preference && $field && !$preference->{$field}) return false;
        if ($category === 'web_info' && (!$preference || !$preference->web_info_enabled)) return false;

        if ($dedupeKey && NotificationDispatch::query()->where('user_id', $userId)->where('dedupe_key', $dedupeKey)->exists()) {
            return false;
        }

        if (!$critical && in_array($category, ['marketing', 'psychology', 'web_info'], true)) {
            if ($this->quietHours($preference?->timezone ?: 'Europe/Istanbul')) return false;
            if (!$this->withinPromotionLimits($userId, $preference?->marketing_frequency ?: 'balanced')) return false;
        }

        return true;
    }

    public function record(int $userId, string $category, ?string $dedupeKey = null, array $source = []): void
    {
        if (!Schema::hasTable('notification_dispatches')) return;
        $values = [
            'user_id' => $userId, 'category' => $category, 'dedupe_key' => $dedupeKey,
            'status' => 'sent', 'source_type' => $source['type'] ?? null,
            'source_id' => $source['id'] ?? null,
        ];
        if ($dedupeKey) NotificationDispatch::query()->firstOrCreate(['user_id'=>$userId,'dedupe_key'=>$dedupeKey], $values);
        else NotificationDispatch::query()->create($values);
    }

    private function quietHours(string $timezone): bool
    {
        try { $hour = Carbon::now($timezone)->hour; }
        catch (\Throwable) { $hour = Carbon::now('Europe/Istanbul')->hour; }
        return $hour >= 22 || $hour < 9;
    }

    private function withinPromotionLimits(int $userId, string $frequency): bool
    {
        $weeklyMax = match ($frequency) { 'low' => 2, 'frequent' => 7, 'off' => 0, default => 5 };
        if ($weeklyMax === 0) return false;
        $query = NotificationDispatch::query()->where('user_id', $userId)
            ->whereIn('category', ['marketing', 'psychology', 'web_info']);
        if ((clone $query)->where('created_at', '>=', now()->subDays(7))->count() >= $weeklyMax) return false;
        if ((clone $query)->whereDate('created_at', today())->count() >= 2) return false;
        return !(clone $query)->where('created_at', '>=', now()->subHours(6))->exists();
    }
}
