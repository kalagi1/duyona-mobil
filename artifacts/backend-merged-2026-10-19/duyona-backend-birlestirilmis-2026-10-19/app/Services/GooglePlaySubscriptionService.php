<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GooglePlaySubscriptionService
{
    public function isConfigured(): bool
    {
        return filled($this->packageName())
            && filled($this->serviceAccountEmail())
            && filled($this->privateKey());
    }

    public function hasLicensePublicKey(): bool
    {
        return filled(config('services.google_play.license_public_key'));
    }

    public function packageName(): string
    {
        return trim((string) config('services.google_play.package_name', 'com.duyonaPsyApp'));
    }

    public function getSubscription(string $packageName, string $purchaseToken): array
    {
        $response = Http::acceptJson()
            ->withToken($this->accessToken())
            ->get(sprintf(
                'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/%s/purchases/subscriptionsv2/tokens/%s',
                rawurlencode($packageName),
                rawurlencode($purchaseToken),
            ));

        if ($response->failed()) {
            throw new RuntimeException(
                $response->json('error.message')
                    ?: $response->body()
                    ?: 'Google Play subscription lookup failed.',
            );
        }

        return $response->json() ?: [];
    }

    public function findLineItemForProduct(array $subscription, string $productId): ?array
    {
        $lineItems = $subscription['lineItems'] ?? [];

        foreach ($lineItems as $lineItem) {
            if (($lineItem['productId'] ?? null) === $productId) {
                return $lineItem;
            }
        }

        return $lineItems[0] ?? null;
    }

    public function acknowledgeSubscription(
        string $packageName,
        string $productId,
        string $purchaseToken,
        ?string $developerPayload = null,
    ): void {
        $response = Http::acceptJson()
            ->withToken($this->accessToken())
            ->post(sprintf(
                'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/%s/purchases/subscriptions/%s/tokens/%s:acknowledge',
                rawurlencode($packageName),
                rawurlencode($productId),
                rawurlencode($purchaseToken),
            ), array_filter([
                'developerPayload' => $developerPayload,
            ], static fn ($value) => filled($value)));

        if ($response->failed()) {
            throw new RuntimeException(
                $response->json('error.message')
                    ?: $response->body()
                    ?: 'Google Play acknowledge failed.',
            );
        }
    }

    private function accessToken(): string
    {
        return Cache::remember('google_play_service_account_access_token', now()->addMinutes(50), function () {
            $response = Http::asForm()->post('https://oauth2.googleapis.com/token', [
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion' => $this->createJwtAssertion(),
            ]);

            if ($response->failed()) {
                throw new RuntimeException(
                    $response->json('error_description')
                        ?: $response->json('error')
                        ?: $response->body()
                        ?: 'Google OAuth token request failed.',
                );
            }

            $accessToken = (string) $response->json('access_token');

            if ($accessToken === '') {
                throw new RuntimeException('Google OAuth token response did not include an access token.');
            }

            return $accessToken;
        });
    }

    private function createJwtAssertion(): string
    {
        $header = [
            'alg' => 'RS256',
            'typ' => 'JWT',
            'kid' => config('services.google_play.service_account_private_key_id'),
        ];
        $issuedAt = time();
        $payload = [
            'iss' => $this->serviceAccountEmail(),
            'scope' => 'https://www.googleapis.com/auth/androidpublisher',
            'aud' => 'https://oauth2.googleapis.com/token',
            'iat' => $issuedAt,
            'exp' => $issuedAt + 3600,
        ];

        $segments = [
            $this->base64UrlEncode(json_encode($header, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)),
            $this->base64UrlEncode(json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)),
        ];

        $signingInput = implode('.', $segments);
        $signature = '';
        $privateKey = openssl_pkey_get_private($this->privateKey());

        if (!$privateKey) {
            throw new RuntimeException('Google Play service account private key could not be parsed.');
        }

        $signed = openssl_sign($signingInput, $signature, $privateKey, OPENSSL_ALGO_SHA256);
        openssl_free_key($privateKey);

        if (!$signed) {
            throw new RuntimeException('Google Play service account JWT signature could not be created.');
        }

        $segments[] = $this->base64UrlEncode($signature);

        return implode('.', $segments);
    }

    private function serviceAccountEmail(): string
    {
        return trim((string) config('services.google_play.service_account_email'));
    }

    private function privateKey(): string
    {
        return str_replace('\\n', "\n", trim((string) config('services.google_play.service_account_private_key')));
    }

    private function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
