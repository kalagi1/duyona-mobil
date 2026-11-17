<?php

namespace App\Services;

use App\Models\UserDeviceToken;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class FirebasePushService
{
    public const PROJECT = 'duyona-7e45f';
    private const KEY_FILE = 'push-settings/firebase.encrypted';
    private const TOKEN_URL = 'https://oauth2.googleapis.com/token';

    public function configured(): bool
    {
        return Storage::disk('local')->exists(self::KEY_FILE);
    }

    public function saveCredentials(array $credentials): void
    {
        if (($credentials['type'] ?? null) !== 'service_account'
            || ($credentials['project_id'] ?? null) !== self::PROJECT
            || !is_string($credentials['client_email'] ?? null)
            || !str_ends_with($credentials['client_email'], '@'.self::PROJECT.'.iam.gserviceaccount.com')
            || !is_string($credentials['private_key'] ?? null)
            || !openssl_pkey_get_private($credentials['private_key'])) {
            throw new RuntimeException('Duyona Firebase projesine ait geçerli bir hizmet hesabı JSON dosyası seçin.');
        }

        $credentials = array_intersect_key($credentials, array_flip(['client_email', 'private_key']));
        $accessToken = $this->accessToken($credentials);
        $response = $this->client($accessToken)->post($this->messageUrl(), [
            'validate_only' => true,
            'message' => ['topic' => 'duyona-credentials-check', 'data' => ['check' => '1']],
        ]);
        if (!$response->successful()) {
            throw new RuntimeException('Firebase Cloud Messaging API erişimi doğrulanamadı.');
        }
        $path = Storage::disk('local')->path(self::KEY_FILE);
        File::ensureDirectoryExists(dirname($path), 0700);
        File::replace($path, Crypt::encrypt($credentials), 0600);
    }

    public static function isToken(string $token): bool
    {
        return preg_match('/^fcm:[A-Za-z0-9_:-]{1,251}$/D', $token) === 1;
    }

    /** Google accepted, rejected, or did not confirm the request. */
    public function send(array $message): array
    {
        if (!$this->configured()) {
            return ['status' => 'failed', 'error' => 'FcmNotConfigured'];
        }

        try {
            $credentials = Crypt::decrypt(Storage::disk('local')->get(self::KEY_FILE));
            $accessToken = $this->accessToken($credentials);
        } catch (\Throwable) {
            return ['status' => 'failed', 'error' => 'FcmAuthenticationFailed'];
        }

        $token = substr($message['to'], 4);
        $data = [
            'body' => json_encode((object) ($message['data'] ?? []), JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR),
        ];
        if (isset($message['categoryId'])) {
            $data['categoryId'] = $message['categoryId'];
        }
        $channel = $message['channelId'] ?? 'default';
        $android = [
            'priority' => $message['priority'] ?? 'high',
            'notification' => [
                'channel_id' => $channel,
                'sound' => $message['sound'] ?? 'default',
                'icon' => 'notification_icon',
            ],
        ];
        if (isset($message['ttl'])) {
            $android['ttl'] = ((int) $message['ttl']).'s';
        }

        try {
            $response = $this->client($accessToken)->post($this->messageUrl(), [
                    'message' => [
                        'token' => $token,
                        'notification' => ['title' => $message['title'], 'body' => $message['body']],
                        'android' => $android,
                        'data' => $data,
                    ],
                ]);
        } catch (ConnectionException) {
            return ['status' => 'uncertain', 'error' => 'FcmConnection'];
        }

        if ($response->successful() && $response->json('name')) {
            return ['status' => 'provider'];
        }

        $error = collect($response->json('error.details') ?? [])->pluck('errorCode')->filter()->first();
        if ($error === 'UNREGISTERED') {
            UserDeviceToken::query()->where('expo_push_token', $message['to'])->delete();
        }
        return [
            'status' => $response->serverError() ? 'uncertain' : 'failed',
            'error' => in_array($error, ['UNREGISTERED', 'SENDER_ID_MISMATCH', 'INVALID_ARGUMENT'], true)
                ? $error : 'FcmHTTP'.$response->status(),
        ];
    }

    private function messageUrl(): string
    {
        return 'https://fcm.googleapis.com/v1/projects/'.self::PROJECT.'/messages:send';
    }

    private function client(string $accessToken): \Illuminate\Http\Client\PendingRequest
    {
        return Http::withToken($accessToken)->acceptJson()->connectTimeout(3)->timeout(5);
    }

    private function accessToken(array $credentials): string
    {
        $cacheKey = 'fcm-oauth:'.hash('sha256', $credentials['client_email'].$credentials['private_key']);
        $cached = Cache::get($cacheKey);
        if (is_string($cached) && $cached !== '') {
            return Crypt::decryptString($cached);
        }

        $now = time();
        $header = $this->encode(json_encode(['alg' => 'RS256', 'typ' => 'JWT'], JSON_THROW_ON_ERROR));
        $claims = $this->encode(json_encode([
            'iss' => $credentials['client_email'],
            'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
            'aud' => self::TOKEN_URL,
            'iat' => $now,
            'exp' => $now + 3600,
        ], JSON_THROW_ON_ERROR));
        $unsigned = $header.'.'.$claims;
        if (!openssl_sign($unsigned, $signature, $credentials['private_key'], OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('Firebase anahtarıyla imza oluşturulamadı.');
        }

        $response = Http::asForm()->acceptJson()->connectTimeout(3)->timeout(5)->post(self::TOKEN_URL, [
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $unsigned.'.'.$this->encode($signature),
        ]);
        $token = $response->json('access_token');
        if (!$response->successful() || !is_string($token) || $token === '') {
            throw new RuntimeException('Google, Firebase hizmet hesabı anahtarını doğrulayamadı.');
        }

        Cache::put($cacheKey, Crypt::encryptString($token), max(1, min(3300, (int) $response->json('expires_in') - 60)));

        return $token;
    }

    private function encode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
