<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserDeviceToken;
use Illuminate\Http\Request;

class DeviceTokenController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'expo_push_token' => 'required|string|max:255',
            'platform' => 'nullable|string|max:30',
            'device_id' => 'nullable|string|max:120',
            'app_state' => 'nullable|in:active,background,inactive',
        ]);

        $state = $data['app_state'] ?? 'active';
        $token = UserDeviceToken::where('expo_push_token', $data['expo_push_token'])->first();

        if ($token) {
            $token->update([
                'user_id' => $request->user()->id,
                'platform' => $data['platform'] ?? $token->platform,
                'device_id' => $data['device_id'] ?? $token->device_id,
                'app_state' => $state,
                'last_active_at' => now(),
            ]);
        } else {
            $token = UserDeviceToken::create([
                'user_id' => $request->user()->id,
                'expo_push_token' => $data['expo_push_token'],
                'platform' => $data['platform'] ?? null,
                'device_id' => $data['device_id'] ?? null,
                'app_state' => $state,
                'last_active_at' => now(),
            ]);
        }

        return response()->json($token);
    }

    public function presence(Request $request)
    {
        $data = $request->validate([
            'expo_push_token' => 'nullable|string|max:255',
            'app_state' => 'required|in:active,background,inactive',
        ]);

        $query = UserDeviceToken::query()->where('user_id', $request->user()->id);

        if (!empty($data['expo_push_token'])) {
            $query->where('expo_push_token', $data['expo_push_token']);
        }

        $query->update([
            'app_state' => $data['app_state'],
            'last_active_at' => now(),
        ]);

        return response()->json(['status' => 'ok']);
    }

    public function destroy(Request $request)
    {
        $data = $request->validate([
            'expo_push_token' => 'required|string|max:255',
        ]);

        UserDeviceToken::where('expo_push_token', $data['expo_push_token'])
            ->where('user_id', $request->user()->id)
            ->delete();

        return response()->json(['status' => 'ok']);
    }
}
