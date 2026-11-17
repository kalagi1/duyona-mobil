<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserDeviceToken;
use App\Services\FirebasePushService;
use Illuminate\Support\Facades\DB;
use Illuminate\Http\Request;

class DeviceTokenController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'expo_push_token' => ['required_without:fcm_push_token', 'prohibits:fcm_push_token', 'string', 'max:255', 'regex:/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]+\]$/D'],
            'fcm_push_token' => 'sometimes|required|string|max:251|regex:/^[A-Za-z0-9_:-]+$/D',
            'platform' => 'nullable|string|max:30',
            'device_id' => 'nullable|string|max:120',
            'app_state' => 'nullable|in:active,background,inactive',
        ]);

        $userId = $request->user()->id;
        $platform = $data['platform'] ?? null;
        if (isset($data['fcm_push_token'])) {
            abort_unless($platform === 'android' && !empty($data['device_id']), 422);
            abort_unless(app(FirebasePushService::class)->configured(), 409);
        }

        $value = isset($data['fcm_push_token']) ? 'fcm:'.$data['fcm_push_token'] : $data['expo_push_token'];
        $token = DB::transaction(function () use ($data, $userId, $platform, $value) {
            $token = UserDeviceToken::updateOrCreate(['expo_push_token' => $value], [
                'user_id' => $userId,
                'platform' => $platform,
                'device_id' => $data['device_id'] ?? null,
                'app_state' => $data['app_state'] ?? 'active',
                'last_active_at' => now(),
            ]);

            if (!empty($data['device_id'])) {
                UserDeviceToken::query()->where('device_id', $data['device_id'])
                    ->where('user_id', $userId)->where('platform', $platform)
                    ->where('id', '!=', $token->id)->delete();
            }
            return $token;
        });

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
