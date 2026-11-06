<?php
namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\{ApplePremiumService, AppleSignedDataVerifier};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB, Log};
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

class ApplePremiumController extends Controller
{
    public function __construct(private ApplePremiumService $apple) {}
    private function guarded(callable $action)
    {
        try { return response()->json($action()); }
        catch (HttpExceptionInterface $e) { return response()->json(['message'=>$e->getMessage()],$e->getStatusCode()); }
        catch (Throwable $e) {
            Log::warning('Apple Premium verification failed', ['exception'=>get_class($e)]);
            return response()->json(['message'=>'Apple aboneligi dogrulanamadi. Premium acilmadi; geri yuklemeyi tekrar dene.'],502);
        }
    }
    public function start(Request $request)
    {
        $data = $request->validate(['plan'=>'required|in:monthly,yearly']);
        return $this->guarded(function () use ($request,$data) {
            abort_unless($this->apple->configured(),503,'Apple sunucu anahtarlari yapilandirilmamis.');
            return ['product_id'=>config('apple-premium.products.'.$data['plan']),'app_account_token'=>$this->apple->accountToken($request->user()->id)];
        });
    }
    public function confirm(Request $request)
    {
        $data = $request->validate(['signed_transaction'=>'required|string|max:64000']);
        return $this->guarded(fn () => $this->apple->confirm($request->user(),$data['signed_transaction']));
    }
    public function sync(Request $request) { return $this->guarded(fn () => $this->apple->refreshUser($request->user())); }
    public function notifications(Request $request, AppleSignedDataVerifier $verifier)
    {
        $data = $request->validate(['signedPayload'=>'required|string|max:64000']);
        return $this->guarded(function () use ($data,$verifier) {
            $notification = $verifier->verify($data['signedPayload']);
            abort_unless(($notification['data']['bundleId'] ?? '') === config('apple-premium.bundle_id'),422,'Apple bildirimi uygulama ile eslesmiyor.');
            $environment = $notification['data']['environment'] ?? '';
            abort_unless($environment === 'Production' || ($environment === 'Sandbox' && config('apple-premium.allow_sandbox')),422,'Apple bildirim ortami gecersiz.');
            if (($notification['notificationType'] ?? '') === 'TEST') return ['status'=>'ok'];
            $tx = $this->apple->verifyReceipt((string) ($notification['data']['signedTransactionInfo'] ?? ''));
            $row = DB::table('apple_premium_subscriptions')->where('original_transaction_id',$tx['originalTransactionId'])->first();
            if (!$row) return ['status'=>'ignored']; // First association requires authenticated signed-receipt restore.
            $user = User::find($row->user_id);
            if (!$user) return ['status'=>'ignored'];
            $this->apple->persist($user,$this->apple->status($row->original_transaction_id,$row->environment));
            return ['status'=>'ok'];
        });
    }
}
