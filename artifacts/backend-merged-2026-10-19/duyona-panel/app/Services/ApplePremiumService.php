<?php
namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\{DB, Http};
use OpenSSLAsymmetricKey;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpException;

class ApplePremiumService
{
    public function __construct(private AppleSignedDataVerifier $verifier) {}
    public function configured(): bool
    {
        return $this->signingKey() !== null;
    }
    private function signingKey(): ?OpenSSLAsymmetricKey
    {
        if (blank(config('apple-premium.issuer_id')) || blank(config('apple-premium.key_id'))) return null;

        $path = (string) config('apple-premium.private_key_path');
        if (!is_file($path) || !is_readable($path)) return null;

        $pem = @file_get_contents($path);
        $key = $pem !== false ? openssl_pkey_get_private($pem) : false;
        if (!$key) return null;

        $details = openssl_pkey_get_details($key);
        return ($details['ec']['curve_name'] ?? '') === 'prime256v1' ? $key : null;
    }
    public function accountToken(int $userId): string
    {
        $hex = hash_hmac('sha256', 'apple-premium:'.$userId, (string) config('app.key'));
        return substr($hex,0,8).'-'.substr($hex,8,4).'-5'.substr($hex,13,3).'-a'.substr($hex,17,3).'-'.substr($hex,20,12);
    }
    private function jwt(): string
    {
        $key = $this->signingKey();
        if (!$key) throw new HttpException(503, 'Apple sunucu dogrulamasi yapilandirilmamis.');
        $header = AppleSignedDataVerifier::base64url(json_encode(['alg'=>'ES256','kid'=>config('apple-premium.key_id'),'typ'=>'JWT']));
        $body = AppleSignedDataVerifier::base64url(json_encode(['iss'=>config('apple-premium.issuer_id'),'iat'=>time()-30,'exp'=>time()+300,'aud'=>'appstoreconnect-v1','bid'=>config('apple-premium.bundle_id')]));
        if (!openssl_sign($header.'.'.$body, $signature, $key, OPENSSL_ALGO_SHA256)) throw new HttpException(503, 'Apple sunucu anahtari gecersiz.');
        return $header.'.'.$body.'.'.AppleSignedDataVerifier::base64url(AppleSignedDataVerifier::rawSignature($signature));
    }
    private function transaction(array $data, string $environment): array
    {
        if (($data['bundleId'] ?? '') !== config('apple-premium.bundle_id') || ($data['environment'] ?? '') !== $environment
            || !in_array($data['productId'] ?? '', config('apple-premium.products'), true)
            || ($data['type'] ?? '') !== 'Auto-Renewable Subscription'
            || !preg_match('/^\d{1,32}$/', (string) ($data['originalTransactionId'] ?? ''))) throw new HttpException(422, 'Apple aboneligi uygulama veya urun ile eslesmiyor.');
        return $data;
    }
    public function verifyReceipt(string $signedTransaction): array
    {
        $source = $this->verifier->verify($signedTransaction);
        $environment = (string) ($source['environment'] ?? '');
        if ($environment !== 'Production' && !($environment === 'Sandbox' && config('apple-premium.allow_sandbox'))) throw new HttpException(422, 'Bu Apple satin alma ortamina izin verilmiyor.');
        return $this->transaction($source, $environment);
    }
    public function status(string $originalId, string $environment): array
    {
        if (!preg_match('/^\d{1,32}$/', $originalId)) throw new HttpException(422, 'Apple islem kimligi gecersiz.');
        if ($environment !== 'Production' && !($environment === 'Sandbox' && config('apple-premium.allow_sandbox'))) throw new HttpException(422, 'Apple ortami desteklenmiyor.');
        $host = $environment === 'Production' ? 'https://api.storekit.apple.com' : 'https://api.storekit-sandbox.apple.com';
        $response = Http::withToken($this->jwt())->acceptJson()->timeout(15)->get($host.'/inApps/v1/subscriptions/'.$originalId);
        if (!$response->successful()) throw new HttpException(502, 'Apple abonelik durumu alinamadi. Biraz sonra geri yuklemeyi tekrar dene.');
        if ($response->json('bundleId') !== config('apple-premium.bundle_id') || $response->json('environment') !== $environment) throw new RuntimeException('Apple sunucu yaniti eslesmiyor.');
        $best = null;
        foreach ((array) $response->json('data', []) as $group) foreach ((array) ($group['lastTransactions'] ?? []) as $item) {
            if (($item['originalTransactionId'] ?? '') !== $originalId) continue;
            $tx = $this->transaction($this->verifier->verify((string) ($item['signedTransactionInfo'] ?? '')), $environment);
            if ($tx['originalTransactionId'] !== $originalId) throw new RuntimeException('Apple islem zinciri eslesmiyor.');
            $until = (int) ($tx['expiresDate'] ?? 0);
            $state = (int) ($item['status'] ?? 0);
            if ($state === 4) {
                $renewal = $this->verifier->verify((string) ($item['signedRenewalInfo'] ?? ''));
                if (($renewal['originalTransactionId'] ?? '') !== $originalId || ($renewal['environment'] ?? '') !== $environment) throw new RuntimeException('Apple yenileme bilgisi eslesmiyor.');
                $until = max($until, (int) ($renewal['gracePeriodExpiresDate'] ?? 0));
            }
            $active = in_array($state, [1,4], true) && empty($tx['revocationDate']) && empty($tx['isUpgraded']) && $until > (int) floor(microtime(true)*1000);
            $candidate = ['original_id'=>$originalId,'environment'=>$environment,'product_id'=>$tx['productId'],'active'=>$active,'expires_at'=>$until > 0 ? CarbonImmutable::createFromTimestampMs($until) : null,'transaction'=>$tx,'status'=>$state];
            if (!$best || ($active && !$best['active']) || ($active === $best['active'] && $until > ($best['expires_at']?->getTimestampMs() ?? 0))) $best = $candidate;
        }
        if (!$best) throw new HttpException(422, 'Apple abonelik kaydi bulunamadi.');
        return $best;
    }
    public function confirm(User $user, string $jws): array
    {
        $source = $this->verifyReceipt($jws);
        $owner = DB::table('apple_premium_subscriptions')->where('original_transaction_id',$source['originalTransactionId'])->value('user_id');
        if ($owner && (int)$owner !== (int)$user->id) throw new HttpException(409, 'Bu Apple aboneligi baska bir Duyona hesabina bagli.');
        $token = strtolower((string) ($source['appAccountToken'] ?? ''));
        $legacyBefore = (string) config('apple-premium.legacy_before');
        $legacy = $legacyBefore !== '' && (int) ($source['originalPurchaseDate'] ?? PHP_INT_MAX) < CarbonImmutable::parse($legacyBefore)->getTimestampMs();
        if (!$owner && $token !== $this->accountToken($user->id) && !$legacy) throw new HttpException(409, 'Bu Apple satin alimi baska bir Duyona hesabina ait.');
        $state = $this->status($source['originalTransactionId'], $source['environment']);
        return $this->persist($user, $state);
    }
    public function persist(User $user, array $state): array
    {
        return DB::transaction(function () use ($user, $state) {
            // Lock the account then the globally unique Apple subscription chain.
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->id);
            DB::table('apple_premium_subscriptions')->insertOrIgnore(['original_transaction_id'=>$state['original_id'],'user_id'=>$user->id,'environment'=>$state['environment'],'product_id'=>$state['product_id'],'active'=>false,'created_at'=>now(),'updated_at'=>now()]);
            $row = DB::table('apple_premium_subscriptions')->where('original_transaction_id',$state['original_id'])->lockForUpdate()->first();
            if ((int) $row->user_id !== (int) $user->id) throw new HttpException(409, 'Bu Apple aboneligi baska bir Duyona hesabina bagli.');
            if ($row->environment !== $state['environment']) throw new HttpException(409, 'Apple abonelik ortami mevcut kayit ile eslesmiyor.');
            $previousUntil = $row->expires_at;
            DB::table('apple_premium_subscriptions')->where('id',$row->id)->update(['active'=>$state['active'],'product_id'=>$state['product_id'],'environment'=>$state['environment'],'expires_at'=>$state['expires_at'],'verified_at'=>now(),'updated_at'=>now()]);
            $latest = DB::table('apple_premium_subscriptions')->where('user_id',$user->id)->where('active',true)->where('expires_at','>',now())->max('expires_at');
            $currentUntil = $lockedUser->premium_until;
            $appleOwned = $currentUntil && $previousUntil && $currentUntil->equalTo(CarbonImmutable::parse($previousUntil));
            if ($latest) {
                $expiry = CarbonImmutable::parse($latest);
                if (!$lockedUser->is_premium || !$currentUntil || $appleOwned || $expiry->greaterThan($currentUntil)) {
                    // Preserve a separately granted lifetime membership.
                    if (!($lockedUser->is_premium && !$currentUntil)) $lockedUser->forceFill(['is_premium'=>true,'premium_until'=>$expiry])->save();
                }
            } elseif ($appleOwned) $lockedUser->forceFill(['is_premium'=>false,'premium_until'=>null])->save();
            $user->refresh();
            return ['status'=>$state['active'] ? 'paid' : 'inactive','is_premium'=>(bool)$user->is_premium,'premium_until'=>$user->premium_until?->toISOString()];
        });
    }
    public function refreshUser(User $user): array
    {
        $rows = DB::table('apple_premium_subscriptions')->where('user_id',$user->id)->get();
        foreach ($rows as $row) $this->persist($user, $this->status($row->original_transaction_id,$row->environment));
        $user->refresh();
        return ['is_premium'=>(bool)$user->is_premium,'premium_until'=>$user->premium_until?->toISOString(),'has_apple_subscription'=>$rows->isNotEmpty()];
    }
}
