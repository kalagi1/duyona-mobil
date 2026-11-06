<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\NetgsmSetting;
use App\Models\User;
use App\Services\NetgsmSmsService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class NetgsmSettingsController extends Controller
{
    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu islem icin yetkiniz yok.');
        }
    }

    public function show(Request $request)
    {
        $this->authorizeAdmin($request);

        return response()->json(NetgsmSetting::query()->first());
    }

    public function update(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'enabled' => 'required|boolean',
            'api_url' => 'required|string|max:255',
            'user_code' => 'required|string|max:255',
            'password' => 'required|string|max:255',
            'msg_header' => 'required|string|max:255',
            'app_name' => 'nullable|string|max:255',
        ]);

        $settings = NetgsmSetting::query()->first();
        if ($settings) {
            $settings->update($data);
        } else {
            $settings = NetgsmSetting::query()->create($data);
        }

        return response()->json($settings);
    }

    public function test(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'phone' => 'required|string|max:30',
            'message' => 'nullable|string|max:500',
        ]);

        $message = trim((string) ($data['message'] ?? ''));
        if ($message === '') {
            $message = 'Duyona test SMS mesaji';
        }

        $result = $this->netgsmSmsService->sendTestMessage($data['phone'], $message);

        return response()->json($result, $result['success'] ? 200 : 422);
    }

    public function sendBulk(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'message' => 'required|string|min:1|max:1000',
            'target' => 'required|in:all,users,psychologists',
        ]);

        $query = User::whereNotNull('phone')
            ->where('phone', '!=', '')
            ->where('is_banned', false);

        if ($data['target'] === 'users') {
            $query->where('role', 'user');
        } elseif ($data['target'] === 'psychologists') {
            $query->where('role', 'psychologist');
        }

        $phones = $query->pluck('phone')->filter()->values();

        // Her numara için NetGSM çağrısı sırayla yapılır; yüzlerce numarada PHP süre sınırına takılıp 500 vermesin.
        @set_time_limit(0);
        ignore_user_abort(true);

        Log::info('Toplu SMS başlatıldı', [
            'target' => $data['target'],
            'phone_count' => $phones->count(),
        ]);

        if ($phones->isEmpty()) {
            return response()->json([
                'total' => 0,
                'sent' => 0,
                'failed' => 0,
                'detail' => 'Hedef kitlede telefon numarası olan kullanıcı bulunamadı.',
            ]);
        }

        $sent = 0;
        $failed = 0;
        $errors = [];

        foreach ($phones as $phone) {
            try {
                $result = $this->netgsmSmsService->sendMessage((string) $phone, $data['message']);
                Log::info('SMS sonuç', ['success' => (bool) ($result['success'] ?? false), 'message' => $result['message'] ?? null]);
                if ($result['success'] ?? false) {
                    $sent++;
                } else {
                    $failed++;
                    $errors[] = ['phone' => $phone, 'reason' => $result['message'] ?? $result['detail'] ?? 'Bilinmiyor'];
                }
            } catch (\Throwable $e) {
                $failed++;
                $errors[] = ['phone' => $phone, 'reason' => $e->getMessage()];
                Log::error('SMS exception', ['error' => $e->getMessage()]);
            }
        }

        return response()->json([
            'total' => $phones->count(),
            'sent' => $sent,
            'failed' => $failed,
            'errors' => array_slice($errors, 0, 10),
        ]);
    }
}
