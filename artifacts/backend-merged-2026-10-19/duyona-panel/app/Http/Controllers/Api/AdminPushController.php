<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Cms\PushCampaignController;
use App\Http\Controllers\Controller;
use App\Models\NotificationCampaign;
use App\Models\NotificationContent;
use App\Models\User;
use App\Models\UserDeviceToken;
use App\Services\ExpoPushService;
use App\Services\PushCampaignService;
use Illuminate\Http\Request;

/**
 * Web admin paneli için toplu bildirim uçları (Bearer token).
 * İş mantığı /cms/push panelindeki PushCampaignController'da; burada yalnızca
 * yönetici kontrolü yapılıp aynı metotlar çağrılır (kural/doğrulama tek yerde kalır).
 */
class AdminPushController extends Controller
{
    private function cms(Request $request): PushCampaignController
    {
        abort_unless($request->user() && $request->user()->role === 'admin', 403, 'Bu islem icin yetkiniz yok.');

        return app(PushCampaignController::class);
    }

    public function summary(Request $request, PushCampaignService $service)
    {
        $this->cms($request);

        $platforms = UserDeviceToken::query()
            ->whereNotNull('expo_push_token')
            ->selectRaw('platform, count(distinct expo_push_token) as total')
            ->groupBy('platform')
            ->pluck('total', 'platform');

        return response()->json([
            'device_count' => count($service->tokens()),
            'platforms' => $platforms,
            'contents' => NotificationContent::query()->latest()->limit(50)->get(),
        ]);
    }

    public function create(Request $request, PushCampaignService $service)
    {
        return $this->cms($request)->create($request, $service);
    }

    public function status(Request $request, string $id, PushCampaignService $service)
    {
        return $this->cms($request)->status($request, $id, $service);
    }

    public function batch(Request $request, string $id, PushCampaignService $service)
    {
        return $this->cms($request)->batch($request, $id, $service);
    }

    public function receipts(Request $request, string $id, PushCampaignService $service)
    {
        return $this->cms($request)->receipts($request, $id, $service);
    }

    public function campaigns(Request $request)
    {
        return $this->cms($request)->campaigns($request);
    }

    public function schedule(Request $request)
    {
        return $this->cms($request)->schedule($request);
    }

    public function updateCampaign(Request $request, NotificationCampaign $campaign)
    {
        return $this->cms($request)->updateCampaign($request, $campaign);
    }

    public function cancelCampaign(Request $request, NotificationCampaign $campaign)
    {
        return $this->cms($request)->cancelCampaign($request, $campaign);
    }

    public function createContent(Request $request)
    {
        return $this->cms($request)->createContent($request);
    }

    public function deleteContent(Request $request, NotificationContent $content)
    {
        return $this->cms($request)->deleteContent($request, $content);
    }

    /**
     * Seçilen tek kullanıcının cihazlarına deneme bildirimi (admin hesabının telefonu yokken test için).
     */
    public function testUser(Request $request, ExpoPushService $push)
    {
        $this->cms($request);

        $data = $request->validate([
            'user' => 'required|string|max:255',
            'title' => 'required|string|max:100',
            'body' => 'required|string|max:500',
        ]);

        $user = User::query()
            ->where('email', $data['user'])
            ->orWhere('username', $data['user'])
            ->first();

        if (!$user) {
            return response()->json(['message' => 'Kullanıcı bulunamadı.'], 404);
        }

        $deviceCount = UserDeviceToken::query()
            ->where('user_id', $user->id)
            ->whereNotNull('expo_push_token')
            ->distinct()
            ->count('expo_push_token');

        if ($deviceCount === 0) {
            return response()->json(['message' => 'Bu kullanıcının kayıtlı cihazı yok (uygulamaya giriş yapıp bildirim izni vermeli).'], 422);
        }

        $accepted = $push->sendPushToUser((int) $user->id, $data['title'], $data['body'], [], true);
        if (!$accepted) {
            return response()->json(['message' => 'Bildirim sağlayıcısı gönderimi onaylamadı. Cihaz kaydını ve bildirim ayarlarını kontrol edin.'], 502);
        }

        return response()->json(['status' => 'sent', 'user' => $user->name ?? $user->username, 'devices' => $deviceCount, 'accepted' => $accepted]);
    }
}
