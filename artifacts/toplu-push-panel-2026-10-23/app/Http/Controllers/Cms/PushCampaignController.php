<?php
namespace App\Http\Controllers\Cms;

use App\Http\Controllers\Controller;
use App\Services\PushCampaignService;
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
        return view('cms.push-campaigns', ['deviceCount'=>count($service->tokens()), 'testCount'=>count($service->tokens($adminId))]);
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
        $data = $request->validate(['id'=>'required|uuid', 'title'=>'required|string|max:100', 'body'=>'required|string|max:500', 'audience'=>'required|in:test,all', 'confirm_all'=>'exclude_unless:audience,all|required|accepted']);
        return $service->create($adminId, $data['id'], $data['title'], $data['body'], $data['audience'] === 'test');
    }
    public function status(Request $request, string $id, PushCampaignService $service) { return $service->status($this->admin($request), $id); }
    public function batch(Request $request, string $id, PushCampaignService $service) { return $service->sendBatch($this->admin($request), $id); }
    public function receipts(Request $request, string $id, PushCampaignService $service) { return $service->receipts($this->admin($request), $id); }
}
