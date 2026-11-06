<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * iOS (App Store) abonelikleri RevenueCat uzerinden yurur; sunucu bunlari bilmiyordu.
 * - webhook: RevenueCat her olayda (satin alma, yenileme, iptal, sure dolma) bu adrese POST eder.
 * - sync: kullanici satin aldiktan hemen sonra uygulama cagirir; sunucu RevenueCat REST API'den
 *   dogrular (istemciye guvenmez) ve users.is_premium / premium_until alanlarini gunceller.
 *
 * .env: REVENUECAT_WEBHOOK_SECRET (webhook Authorization basligi), REVENUECAT_SECRET_KEY (v1 REST gizli anahtari)
 */
class RevenueCatController extends Controller
{
    public function webhook(Request $request)
    {
        $secret = (string) (config('revenuecat.webhook_secret') ?: config('services.revenuecat.webhook_secret'));
        if ($secret === '') {
            // Gizli anahtar tanimli degilse kimlik dogrulamasiz istek kabul edilmez.
            return response()->json(['message' => 'Webhook yapilandirilmamis.'], 503);
        }

        $header = (string) $request->header('Authorization', '');
        $provided = str_starts_with($header, 'Bearer ') ? substr($header, 7) : $header;
        if (!hash_equals($secret, trim($provided))) {
            return response()->json(['message' => 'Yetkisiz.'], 401);
        }

        $event = (array) $request->input('event', []);
        $type = strtoupper((string) ($event['type'] ?? ''));

        if ($type === '' || $type === 'TEST') {
            return response()->json(['status' => 'ok']);
        }

        $user = $this->resolveUser($event);
        if (!$user) {
            Log::warning('RevenueCat webhook: kullanici bulunamadi', ['type' => $type, 'app_user_id' => $event['app_user_id'] ?? null]);
            return response()->json(['status' => 'ignored']);
        }

        // Re-read current provider state: delayed/replayed events must not grant
        // unrelated products or overwrite a newer renewal with an old expiration.
        return $this->syncUser($user);
    }

    /** Giris yapmis kullanicinin abonelik durumunu RevenueCat'ten dogrulayip esitler. */
    public function sync(Request $request)
    {
        return $this->syncUser($request->user());
    }

    private function syncUser(User $user)
    {
        $key = (string) (config('revenuecat.secret_key') ?: config('services.revenuecat.secret_key'));

        if ($key === '') {
            return response()->json([
                'message' => 'RevenueCat dogrulamasi yapilandirilmamis.',
                'is_premium' => (bool) $user->is_premium,
                'premium_until' => optional($user->premium_until)?->toISOString(),
            ], 503);
        }

        try {
            $response = Http::withToken($key)
                ->acceptJson()
                ->timeout(12)
                ->get('https://api.revenuecat.com/v1/subscribers/' . rawurlencode((string) $user->id));

            if (!$response->successful()) {
                return response()->json(['message' => 'RevenueCat yanit vermedi.'], 502);
            }

            if (!is_array(data_get($response->json(), 'subscriber'))) {
                return response()->json(['message' => 'Abonelik doğrulama yanıtı geçersiz.'], 502);
            }
            $entitlements = (array) data_get($response->json(), 'subscriber.entitlements', []);
            $active = false;
            $latest = null;

            foreach ($entitlements as $entitlement) {
                if (!is_array($entitlement) || !array_key_exists('expires_date', $entitlement)) continue;
                $expires = $entitlement['expires_date'] ?? null;
                if ($expires === null) {
                    // omur boyu hak
                    $active = true;
                    $latest = null;
                    break;
                }
                $expiresAt = CarbonImmutable::parse($expires);
                if ($expiresAt->isFuture()) {
                    $active = true;
                    if (!$latest || $expiresAt->greaterThan($latest)) {
                        $latest = $expiresAt;
                    }
                }
            }

            // Products may have been purchased before an entitlement was attached.
            // Only accept configured Premium SKUs from the authenticated user's
            // server-to-server RevenueCat record. Never accept client receipt flags.
            $products = (array) config('revenuecat.premium_product_ids', []);
            foreach ((array) data_get($response->json(), 'subscriber.subscriptions', []) as $productId => $subscription) {
                if (!in_array($productId, $products, true) || !is_array($subscription)
                    || !empty($subscription['refunded_at']) || empty($subscription['expires_date'])) {
                    continue;
                }
                $expiresAt = CarbonImmutable::parse($subscription['expires_date']);
                if ($expiresAt->isFuture()) {
                    if (!$active || ($latest && $expiresAt->greaterThan($latest))) $latest = $expiresAt;
                    $active = true;
                }
            }

            $this->apply($user, $active, $active ? $latest : null, 'sync');

            return response()->json([
                'is_premium' => $active,
                'premium_until' => $active ? $latest?->toISOString() : null,
            ]);
        } catch (Throwable $exception) {
            Log::warning('RevenueCat sync hatasi: ' . $exception->getMessage(), ['user_id' => $user->id]);
            return response()->json(['message' => 'Abonelik dogrulanamadi.'], 502);
        }
    }

    private function resolveUser(array $event): ?User
    {
        $candidates = array_filter(array_merge(
            [$event['app_user_id'] ?? null, $event['original_app_user_id'] ?? null],
            (array) ($event['aliases'] ?? [])
        ), fn ($id) => is_string($id) || is_int($id));

        foreach ($candidates as $id) {
            if (ctype_digit((string) $id)) {
                $user = User::query()->find((int) $id);
                if ($user) {
                    return $user;
                }
            }
        }

        return null;
    }

    private function apply(User $user, bool $active, ?CarbonImmutable $expiresAt, string $source): void
    {
        $user->forceFill([
            'is_premium' => $active,
            'premium_until' => $active ? $expiresAt : $user->premium_until,
        ])->save();

        Log::info('Premium durumu guncellendi', [
            'user_id' => $user->id,
            'is_premium' => $active,
            'premium_until' => optional($expiresAt)?->toISOString(),
            'source' => $source,
        ]);
    }
}
