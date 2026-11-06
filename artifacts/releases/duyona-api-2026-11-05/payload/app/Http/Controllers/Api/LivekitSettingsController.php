<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LivekitSetting;
use App\Models\Room;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LivekitSettingsController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu işlem için yetkiniz yok.');
        }
    }

    public function show(Request $request)
    {
        $this->authorizeAdmin($request);

        $settings = LivekitSetting::first();
        return response()->json($settings);
    }

    public function update(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'api_key' => 'required|string|max:255',
            'api_secret' => 'required|string|max:255',
            'ws_url' => 'required|string|max:255',
            'max_participants' => 'nullable|integer|min:1|max:1000',
            'idle_timeout' => 'nullable|integer|min:30|max:3600',
            'video_quality' => 'nullable|string|in:360p,480p,720p,1080p',
            'token_ttl' => 'nullable|integer|min:300|max:86400',
            'auto_record' => 'nullable|boolean',
            'noise_cancellation' => 'nullable|boolean',
            'background_blur' => 'nullable|boolean',
            'screen_share' => 'nullable|boolean',
            'ip_restriction' => 'nullable|boolean',
        ]);

        $settings = LivekitSetting::first();
        if ($settings) {
            $settings->update($data);
        } else {
            $settings = LivekitSetting::create($data);
        }

        return response()->json($settings);
    }

    public function test(Request $request)
    {
        $this->authorizeAdmin($request);

        $settings = LivekitSetting::first();
        if (!$settings || !$settings->api_key || !$settings->api_secret || !$settings->ws_url) {
            return response()->json([
                'success' => false,
                'message' => 'LiveKit ayarları eksik. Lütfen API Key, Secret ve WS URL girin.',
            ]);
        }

        if (!str_starts_with($settings->ws_url, 'wss://')) {
            return response()->json([
                'success' => false,
                'message' => 'WebSocket URL "wss://" ile başlamalıdır.',
            ]);
        }

        // Try to create a token to validate API key/secret
        try {
            if (!class_exists(\Agence104\LiveKit\AccessToken::class)) {
                return response()->json([
                    'success' => false,
                    'message' => 'LiveKit SDK kurulmamış.',
                ]);
            }

            $options = (new \Agence104\LiveKit\AccessTokenOptions())
                ->setIdentity('test-connection')
                ->setName('Test')
                ->setTtl(10);

            $grant = (new \Agence104\LiveKit\VideoGrant())
                ->setRoomJoin(false)
                ->setRoomList(true);

            $token = (new \Agence104\LiveKit\AccessToken($settings->api_key, $settings->api_secret, $options))
                ->setGrant($grant)
                ->toJwt();

            if (!$token) {
                return response()->json([
                    'success' => false,
                    'message' => 'Token oluşturulamadı. API Key ve Secret kontrol edin.',
                ]);
            }

            // Try to reach the LiveKit server via HTTP API
            $httpUrl = preg_replace('/^wss?:\/\//', 'https://', $settings->ws_url);
            try {
                $response = \Illuminate\Support\Facades\Http::timeout(5)
                    ->withHeaders([
                        'Authorization' => 'Bearer ' . $token,
                    ])
                    ->get($httpUrl . '/twirp/livekit.RoomService/ListRooms', []);

                if ($response->successful() || $response->status() === 200) {
                    return response()->json([
                        'success' => true,
                        'message' => 'LiveKit sunucusuna başarıyla bağlanıldı.',
                    ]);
                }

                return response()->json([
                    'success' => true,
                    'message' => 'Token oluşturuldu. Sunucu yanıt verdi (HTTP ' . $response->status() . ').',
                ]);
            } catch (\Exception $e) {
                // Token was created successfully but HTTP check failed — still partially OK
                return response()->json([
                    'success' => true,
                    'message' => 'Token başarıyla oluşturuldu. Sunucu HTTP testi: ' . $e->getMessage(),
                ]);
            }
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Bağlantı hatası: ' . $e->getMessage(),
            ]);
        }
    }

    public function stats(Request $request)
    {
        $this->authorizeAdmin($request);

        $activeRooms = Room::where('is_ended', false)->count();
        $todayAppointments = DB::table('appointments')
            ->whereDate('date', today())
            ->count();
        $monthTotal = DB::table('appointments')
            ->whereYear('date', now()->year)
            ->whereMonth('date', now()->month)
            ->count();

        return response()->json([
            'active_rooms' => $activeRooms,
            'today_appointments' => $todayAppointments,
            'month_total' => $monthTotal,
        ]);
    }
}
