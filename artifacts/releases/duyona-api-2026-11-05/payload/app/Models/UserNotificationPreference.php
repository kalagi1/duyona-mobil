<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserNotificationPreference extends Model
{
    protected $fillable = [
        'user_id', 'push_enabled', 'messages_enabled', 'social_enabled',
        'rooms_enabled', 'room_reminders_enabled', 'psychology_content_enabled',
        'marketing_enabled', 'web_info_enabled', 'marketing_frequency', 'timezone',
    ];

    protected $casts = [
        'push_enabled' => 'boolean',
        'messages_enabled' => 'boolean',
        'social_enabled' => 'boolean',
        'rooms_enabled' => 'boolean',
        'room_reminders_enabled' => 'boolean',
        'psychology_content_enabled' => 'boolean',
        'marketing_enabled' => 'boolean',
        'web_info_enabled' => 'boolean',
    ];

    public static function defaults(int $userId): array
    {
        return [
            'user_id' => $userId,
            'push_enabled' => true,
            'messages_enabled' => true,
            'social_enabled' => true,
            'rooms_enabled' => true,
            'room_reminders_enabled' => true,
            'psychology_content_enabled' => false,
            'marketing_enabled' => false,
            'web_info_enabled' => false,
            'marketing_frequency' => 'balanced',
            'timezone' => 'Europe/Istanbul',
        ];
    }
}
