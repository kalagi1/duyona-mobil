<?php
namespace App\Http\Controllers\Cms;

use App\Http\Controllers\Controller;
use App\Services\FirebasePushService;
use App\Services\PushCampaignService;
use App\Models\NotificationCampaign;
use App\Models\NotificationDispatch;
use App\Models\NotificationContent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class PushCampaignController extends Controller
{
    private function admin(Request $request): int
    {
        abort_unless($request->user() && $request->user()->role === 'admin', 403);
        abort_if($request->user()->is_banned || $request->user()->is_suspended, 403);
        return (int) $request->user()->id;
    }
    public function index(Request $request, PushCampaignService $service)
    {
        if (!Auth::check()) return view('cms.push-login');
        $adminId = $this->admin($request);
        $campaigns = NotificationCampaign::query()->where('admin_id',$adminId)->latest()->limit(30)->get();
        $campaigns->each(fn($campaign) => $campaign->setAttribute('opened_count', NotificationDispatch::query()
            ->where('source_type','campaign')->where('dedupe_key','like','campaign:'.$campaign->id.':%')->whereNotNull('opened_at')->count()));
        return view('cms.push-campaigns', [
            'deviceCount'=>count($service->tokens()), 'testCount'=>count($service->tokens($adminId)),
            'campaigns'=>$campaigns,
            'firebaseConfigured'=>app(FirebasePushService::class)->configured(),
            'firebaseProject'=>FirebasePushService::PROJECT,
            'contents'=>NotificationContent::query()->latest()->limit(50)->get(),
        ]);
    }
    public function saveFirebase(Request $request, FirebasePushService $firebase)
    {
        $this->admin($request);
        $request->validate(['firebase_key' => 'required|file|max:16']);
        $credentials = json_decode($request->file('firebase_key')->get(), true);
        if (!is_array($credentials)) {
            return back()->withErrors(['firebase_key' => 'Geçerli bir Firebase hizmet hesabı JSON dosyası seçin.']);
        }

        try {
            $firebase->saveCredentials($credentials);
        } catch (\Throwable) {
            return back()->withErrors(['firebase_key' => 'Anahtar doğrulanamadı. Proje, Firebase Cloud Messaging API ve hizmet hesabı izinlerini kontrol edin.']);
        }

        return back()->with('firebase_status', 'Android bildirim anahtarı doğrulandı ve şifreli olarak kaydedildi.');
    }

    public function login(Request $request)
    {
        $credentials = $request->validate(['email'=>'required|email', 'password'=>'required|string']);
        if (!Auth::attempt(array_merge($credentials, ['role'=>'admin']))) return back()->withErrors(['email'=>'Admin e-posta veya şifresi hatalı.']);
        if ($request->user()->is_banned || $request->user()->is_suspended) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            return back()->withErrors(['email'=>'Bu hesabın yönetici erişimi kapalı.']);
        }
        $request->session()->regenerate();
        return redirect()->route('push-panel');
    }
    public function logout(Request $request)
    {
        Auth::logout(); $request->session()->invalidate(); $request->session()->regenerateToken();
        return redirect()->route('push-panel');
    }
    public function create(Request $request, PushCampaignService $service)
    {
        $adminId = $this->admin($request);
        $data = $request->validate(['id'=>'required|uuid', 'title'=>'required|string|max:100', 'body'=>'required|string|max:500', 'audience'=>'required|in:test,all,psychologists,room_managers,users', 'confirm_all'=>'exclude_if:audience,test|required|accepted']);
        return $service->create($adminId, $data['id'], $data['title'], $data['body'], $data['audience'] === 'test', $data['audience']);
    }
    public function status(Request $request, string $id, PushCampaignService $service) { return $service->status($this->admin($request), $id); }
    public function batch(Request $request, string $id, PushCampaignService $service) { return $service->sendBatch($this->admin($request), $id); }
    public function receipts(Request $request, string $id, PushCampaignService $service) { return $service->receipts($this->admin($request), $id); }

    public function campaigns(Request $request)
    {
        $adminId = $this->admin($request);
        $campaigns = NotificationCampaign::query()->where('admin_id',$adminId)->latest()->limit(100)->get();
        $campaigns->each(fn($campaign) => $campaign->setAttribute('opened_count', NotificationDispatch::query()
            ->where('dedupe_key','like','campaign:'.$campaign->id.':%')->whereNotNull('opened_at')->count()));
        return $campaigns;
    }

    public function schedule(Request $request)
    {
        $adminId = $this->admin($request);
        $data = $this->campaignData($request);
        $status = $request->input('action') === 'draft' ? 'draft' : 'scheduled';
        $scheduledAt = $status === 'draft' ? null : ($data['scheduled_at'] ?? now());
        $campaign = NotificationCampaign::query()->create(array_merge($data, [
            'id'=>(string) \Illuminate\Support\Str::uuid(), 'admin_id'=>$adminId,
            'status'=>$status, 'scheduled_at'=>$scheduledAt,
        ]));
        return response()->json($campaign, 201);
    }

    public function updateCampaign(Request $request, NotificationCampaign $campaign)
    {
        $adminId = $this->admin($request);
        abort_unless((int)$campaign->admin_id === $adminId,403);
        abort_unless(in_array($campaign->status,['draft','scheduled'],true),422,'Gönderimi başlamış kampanya düzenlenemez.');
        $data = $this->campaignData($request);
        $campaign->update($data);
        return response()->json($campaign->fresh());
    }

    public function cancelCampaign(Request $request, NotificationCampaign $campaign)
    {
        $adminId = $this->admin($request);
        abort_unless((int)$campaign->admin_id === $adminId,403);
        abort_unless(in_array($campaign->status,['draft','scheduled'],true),422,'Gönderimi başlamış kampanya iptal edilemez.');
        $campaign->update(['status'=>'cancelled']);
        return response()->json($campaign->fresh());
    }

    private function campaignData(Request $request): array
    {
        $data = $request->validate([
            'title'=>'required|string|max:100', 'body'=>'required|string|max:500',
            'category'=>'required|in:marketing,psychology,room,web_info',
            'audience'=>'required|in:test,all,psychologists,room_managers,users', 'target_type'=>'required|in:screen,web,none',
            'target_value'=>'nullable|string|max:500', 'scheduled_at'=>'nullable|date',
            'legal_approval'=>'required_if:category,web_info|accepted',
        ]);
        if ($data['target_type'] === 'web') {
            abort_unless(preg_match('#^https://(www\.)?duyona\.com(?:/|$)#i',(string)($data['target_value']??'')),422,'Yalnızca duyona.com bağlantısına izin verilir.');
        }
        if ($data['target_type'] === 'screen') {
            abort_unless(preg_match('#^/(home|rooms|notifications|discover/updates)$#',(string)($data['target_value']??'')),422,'İzin verilmeyen uygulama ekranı.');
        }
        unset($data['legal_approval']);
        return $data;
    }

    public function createContent(Request $request)
    {
        $adminId=$this->admin($request);
        $data=$request->validate(['title'=>'required|string|max:100','body'=>'required|string|max:500','screen_path'=>'required|in:/home,/rooms,/notifications,/discover/updates','interest_tags'=>'nullable|array','interest_tags.*'=>'string|max:50']);
        return response()->json(NotificationContent::query()->create(array_merge($data,['created_by'=>$adminId,'is_active'=>true])),201);
    }

    public function deleteContent(Request $request, NotificationContent $content)
    {
        $this->admin($request);
        $content->delete();
        return response()->json(['status'=>'ok']);
    }
}
