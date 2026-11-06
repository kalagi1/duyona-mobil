<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotificationPreference;
use Illuminate\Http\Request;

class NotificationPreferenceController extends Controller
{
    public function show(Request $request)
    {
        return response()->json($this->preference((int) $request->user()->id));
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'push_enabled' => 'sometimes|boolean',
            'messages_enabled' => 'sometimes|boolean',
            'social_enabled' => 'sometimes|boolean',
            'rooms_enabled' => 'sometimes|boolean',
            'room_reminders_enabled' => 'sometimes|boolean',
            'psychology_content_enabled' => 'sometimes|boolean',
            'marketing_enabled' => 'sometimes|boolean',
            'web_info_enabled' => 'sometimes|boolean',
            'marketing_frequency' => 'sometimes|in:low,balanced,frequent,off',
            'timezone' => 'sometimes|timezone:all',
        ]);

        if (($data['marketing_frequency'] ?? null) === 'off') {
            $data['marketing_enabled'] = false;
        }

        $preference = $this->preference((int) $request->user()->id);
        $preference->update($data);
        return response()->json($preference->fresh());
    }

    private function preference(int $userId): UserNotificationPreference
    {
        return UserNotificationPreference::query()->firstOrCreate(
            ['user_id' => $userId],
            UserNotificationPreference::defaults($userId)
        );
    }
}
