<?php

namespace App\Services;

use App\Models\PaytrPaymentSession;
use App\Models\PaytrSetting;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\URL;
use RuntimeException;

class PaytrService
{
    private function buildResultUrl(PaytrPaymentSession $session, string $status): string
    {
        $configuredUrl = trim((string) config('services.paytr.result_url', ''));

        if ($configuredUrl !== '') {
            $separator = str_contains($configuredUrl, '?') ? '&' : '?';

            return $configuredUrl . $separator . http_build_query([
                'session' => $session->session_uuid,
                'status' => $status,
                'merchant_oid' => $session->merchant_oid,
            ]);
        }

        return URL::to('/paytr/mobile-result/' . $session->session_uuid . '?status=' . $status);
    }

    public function buildHostedCheckoutUrl(PaytrPaymentSession $session, string $title = 'Seans Odemesi'): string
    {
        $configuredUrl = trim((string) config('services.paytr.checkout_url', ''));

        if ($configuredUrl !== '') {
            $separator = str_contains($configuredUrl, '?') ? '&' : '?';

            return $configuredUrl . $separator . http_build_query([
                'session' => $session->session_uuid,
                'merchant_oid' => $session->merchant_oid,
                'title' => $title,
                'checkout_url' => $session->checkout_url,
            ]);
        }

        return URL::to('/paytr/mobile-checkout/' . $session->session_uuid);
    }

    private function clean(?string $value): string
    {
        return trim((string) $value);
    }

    public function directPostUrl(): string
    {
        return 'https://www.paytr.com/odeme';
    }

    private function flag(mixed $value): int
    {
        return filter_var($value, FILTER_VALIDATE_BOOLEAN) ? 1 : 0;
    }

    public function settings(): ?PaytrSetting
    {
        return PaytrSetting::query()->latest('id')->first();
    }

    public function isConfigured(): bool
    {
        $settings = $this->settings();

        return (bool) ($settings?->enabled
            && $this->clean($settings?->merchant_id)
            && $this->clean($settings?->merchant_key)
            && $this->clean($settings?->merchant_salt));
    }

    public function createIframeCheckout(PaytrPaymentSession $session, User $user, User $psychologist, Request $request): array
    {
        $settings = $this->settings();
        if (!$settings || !$this->isConfigured()) {
            throw new RuntimeException('PayTR ayarlari yapilmamis veya pasif.');
        }

        $currency = $settings->currency ?: 'TL';
        $paymentAmount = (int) round(((float) $session->amount) * 100);
        $userIp = $this->resolveUserIp($settings, $request);
        $basket = [
            [
                $this->resolveBasketTitle($session, $psychologist),
                number_format((float) $session->amount, 2, '.', ''),
                1,
            ],
        ];
        $basketEncoded = base64_encode(json_encode($basket, JSON_UNESCAPED_UNICODE));

        $okUrl = $this->buildResultUrl($session, 'success');
        $failUrl = $this->buildResultUrl($session, 'failed');
        $testMode = $this->flag($settings->test_mode);
        $debugMode = $this->flag($settings->debug_on);

        $merchantId = $this->clean($settings->merchant_id);
        $merchantKey = $this->clean($settings->merchant_key);
        $merchantSalt = $this->clean($settings->merchant_salt);

        $hashStr =
            $merchantId .
            $userIp .
            $session->merchant_oid .
            ($user->email ?: ('user' . $user->id . '@duyona.local')) .
            $paymentAmount .
            $basketEncoded .
            ((int) $settings->no_installment) .
            ((int) $settings->max_installment) .
            $currency .
            $testMode;

        $token = base64_encode(hash_hmac('sha256', $hashStr . $merchantSalt, $merchantKey, true));

        $payload = [
            'merchant_id' => $merchantId,
            'user_ip' => $userIp,
            'merchant_oid' => $session->merchant_oid,
            'email' => $user->email ?: ('user' . $user->id . '@duyona.local'),
            'payment_amount' => $paymentAmount,
            'paytr_token' => $token,
            'user_basket' => $basketEncoded,
            'debug_on' => $debugMode,
            'no_installment' => (int) $settings->no_installment,
            'max_installment' => (int) $settings->max_installment,
            'user_name' => $user->name ?: 'Duyona Kullanicisi',
            'user_address' => 'Duyona Mobil Uygulama',
            'user_phone' => $user->phone ?: '05000000000',
            'merchant_ok_url' => $okUrl,
            'merchant_fail_url' => $failUrl,
            'timeout_limit' => (int) ($settings->timeout_limit ?: 30),
            'currency' => $currency,
            'test_mode' => $testMode,
            'lang' => 'tr',
        ];

        $response = Http::asForm()->post('https://www.paytr.com/odeme/api/get-token', $payload);
        $data = $response->json();
        if (!$response->successful() || !is_array($data) || ($data['status'] ?? null) !== 'success') {
            throw new RuntimeException($data['reason'] ?? 'PayTR token alınamadi.');
        }

        return [
            'checkout_url' => 'https://www.paytr.com/odeme/guvenli/' . $data['token'],
            'request_payload' => $payload,
            'user_ip' => $userIp,
        ];
    }

    public function buildDirectCheckoutPayload(PaytrPaymentSession $session, User $user, User $psychologist, Request $request): array
    {
        $settings = $this->settings();
        if (!$settings || !$this->isConfigured()) {
            throw new RuntimeException('PayTR ayarlari yapilmamis veya pasif.');
        }

        $currency = $settings->currency ?: 'TL';
        $userIp = $this->resolveUserIp($settings, $request);
        $paymentAmount = number_format((float) $session->amount, 2, '.', '');
        $basket = htmlentities(json_encode([
            [
                $this->resolveBasketTitle($session, $psychologist),
                $paymentAmount,
                1,
            ],
        ], JSON_UNESCAPED_UNICODE), ENT_QUOTES, 'UTF-8');

        $testMode = (string) $this->flag($settings->test_mode);
        $non3d = '0';
        $installmentCount = '0';
        $paymentType = 'card';
        $okUrl = $this->buildResultUrl($session, 'success');
        $failUrl = $this->buildResultUrl($session, 'failed');

        $merchantId = $this->clean($settings->merchant_id);
        $merchantKey = $this->clean($settings->merchant_key);
        $merchantSalt = $this->clean($settings->merchant_salt);

        $hashStr =
            $merchantId .
            $userIp .
            $session->merchant_oid .
            ($user->email ?: ('user' . $user->id . '@duyona.local')) .
            $paymentAmount .
            $paymentType .
            $installmentCount .
            $currency .
            $testMode .
            $non3d;

        $token = base64_encode(hash_hmac('sha256', $hashStr . $merchantSalt, $merchantKey, true));

        return [
            'merchant_id' => $merchantId,
            'paytr_token' => $token,
            'user_ip' => $userIp,
            'merchant_oid' => $session->merchant_oid,
            'email' => $user->email ?: ('user' . $user->id . '@duyona.local'),
            'payment_type' => $paymentType,
            'payment_amount' => $paymentAmount,
            'installment_count' => $installmentCount,
            'currency' => $currency,
            'test_mode' => $testMode,
            'non_3d' => $non3d,
            'merchant_ok_url' => $okUrl,
            'merchant_fail_url' => $failUrl,
            'user_name' => $user->name ?: 'Duyona Kullanicisi',
            'user_address' => 'Duyona Mobil Uygulama',
            'user_phone' => $user->phone ?: '05000000000',
            'user_basket' => $basket,
            'debug_on' => (string) $this->flag($settings->debug_on),
            'client_lang' => 'tr',
            'non3d_test_failed' => '0',
            'card_type' => '',
            'request_exp_date' => (string) optional($session->expires_at)->timestamp,
            '__debug' => [
                'merchant_id' => $merchantId,
                'user_ip' => $userIp,
                'merchant_oid' => $session->merchant_oid,
                'email' => $user->email ?: ('user' . $user->id . '@duyona.local'),
                'payment_amount' => $paymentAmount,
                'payment_type' => $paymentType,
                'installment_count' => $installmentCount,
                'currency' => $currency,
                'test_mode' => $testMode,
                'non_3d' => $non3d,
                'hash_str' => $hashStr,
                'token' => $token,
            ],
        ];
    }

    public function callbackHash(string $merchantOid, string $status, string $totalAmount): string
    {
        $settings = $this->settings();
        if (!$settings) {
            return '';
        }

        return base64_encode(hash_hmac('sha256', $merchantOid . $this->clean($settings->merchant_salt) . $status . $totalAmount, $this->clean($settings->merchant_key), true));
    }

    public function createIframeToken(PaytrSetting $settings, array $payload): array
    {
        $testMode = $this->flag($payload['test_mode'] ?? 0);
        $debugMode = $this->flag($payload['debug_on'] ?? 0);
        $basket = base64_encode(json_encode($payload['basket'], JSON_UNESCAPED_UNICODE));
        $hashStr =
            $this->clean($settings->merchant_id) .
            $payload['user_ip'] .
            $payload['merchant_oid'] .
            $payload['email'] .
            $payload['payment_amount'] .
            $basket .
            $payload['no_installment'] .
            $payload['max_installment'] .
            $payload['currency'] .
            $testMode;

        $token = base64_encode(hash_hmac('sha256', $hashStr . $this->clean($settings->merchant_salt), $this->clean($settings->merchant_key), true));

        $response = Http::asForm()->post('https://www.paytr.com/odeme/api/get-token', [
            'merchant_id' => $this->clean($settings->merchant_id),
            'user_ip' => $payload['user_ip'],
            'merchant_oid' => $payload['merchant_oid'],
            'email' => $payload['email'],
            'payment_amount' => $payload['payment_amount'],
            'paytr_token' => $token,
            'user_basket' => $basket,
            'debug_on' => $debugMode,
            'no_installment' => $payload['no_installment'],
            'max_installment' => $payload['max_installment'],
            'user_name' => $payload['user_name'],
            'user_address' => $payload['user_address'],
            'user_phone' => $payload['user_phone'],
            'merchant_ok_url' => $payload['merchant_ok_url'],
            'merchant_fail_url' => $payload['merchant_fail_url'],
            'timeout_limit' => $payload['timeout_limit'],
            'currency' => $payload['currency'],
            'test_mode' => $testMode,
            'lang' => 'tr',
        ]);

        $data = $response->json();
        if (!$response->successful() || !is_array($data) || ($data['status'] ?? null) !== 'success') {
            throw new RuntimeException($data['reason'] ?? 'PayTR token alınamadı.');
        }

        return $data;
    }

    public function verifyCallbackHash(PaytrSetting $settings, string $merchantOid, string $status, string $totalAmount, string $hash): bool
    {
        $expected = base64_encode(hash_hmac('sha256', $merchantOid . $this->clean($settings->merchant_salt) . $status . $totalAmount, $this->clean($settings->merchant_key), true));
        return hash_equals($expected, $hash);
    }

    public function refundPayment(PaytrPaymentSession $session, float $amount, ?string $referenceNo = null): array
    {
        $settings = $this->settings();
        if (!$settings || !$this->isConfigured()) {
            throw new RuntimeException('PayTR ayarlari yapilmamis veya pasif.');
        }

        if (!$session->merchant_oid) {
            throw new RuntimeException('Iade icin merchant oid bulunamadi.');
        }

        $returnAmount = number_format($amount, 2, '.', '');
        $merchantId = $this->clean($settings->merchant_id);
        $merchantKey = $this->clean($settings->merchant_key);
        $merchantSalt = $this->clean($settings->merchant_salt);
        $tokenSource = $merchantId . $session->merchant_oid . $returnAmount . $merchantSalt;
        $token = base64_encode(hash_hmac('sha256', $tokenSource, $merchantKey, true));

        $payload = [
            'merchant_id' => $merchantId,
            'merchant_oid' => $session->merchant_oid,
            'return_amount' => $returnAmount,
            'paytr_token' => $token,
        ];

        if ($referenceNo) {
            $payload['reference_no'] = $referenceNo;
        }

        $response = Http::asForm()->post('https://www.paytr.com/odeme/iade', $payload);
        $data = $response->json();

        if (!$response->successful() || !is_array($data) || ($data['status'] ?? null) !== 'success') {
            throw new RuntimeException($data['err_msg'] ?? $data['reason'] ?? 'PayTR iade islemi basarisiz oldu.');
        }

        return [
            'request_payload' => $payload,
            'response_payload' => $data,
        ];
    }

    public function createPlatformTransfer(array $payload): array
    {
        $settings = $this->settings();
        if (!$settings || !$this->isConfigured()) {
            throw new RuntimeException('PayTR ayarlari yapilmamis veya pasif.');
        }

        $merchantId = $this->clean($settings->merchant_id);
        $merchantKey = $this->clean($settings->merchant_key);
        $merchantSalt = $this->clean($settings->merchant_salt);
        $merchantOid = trim((string) ($payload['merchant_oid'] ?? ''));
        $transId = trim((string) ($payload['trans_id'] ?? ''));
        $transferName = trim((string) ($payload['transfer_name'] ?? ''));
        $transferIban = strtoupper(preg_replace('/\s+/', '', trim((string) ($payload['transfer_iban'] ?? ''))));
        $submerchantAmount = (int) round(((float) ($payload['submerchant_amount'] ?? 0)) * 100);
        $totalAmount = (int) round(((float) ($payload['total_amount'] ?? 0)) * 100);

        if ($merchantOid === '' || $transId === '' || $transferName === '' || $transferIban === '') {
            throw new RuntimeException('PayTR pazaryeri aktarımı için zorunlu alanlar eksik.');
        }

        if ($submerchantAmount <= 0 || $totalAmount <= 0) {
            throw new RuntimeException('PayTR pazaryeri aktarım tutarı geçersiz.');
        }

        $hashStr = $merchantId . $merchantOid . $transId . $submerchantAmount . $totalAmount . $transferName . $transferIban;
        $token = base64_encode(hash_hmac('sha256', $hashStr . $merchantSalt, $merchantKey, true));

        $postValues = [
            'merchant_id' => $merchantId,
            'merchant_oid' => $merchantOid,
            'trans_id' => $transId,
            'submerchant_amount' => $submerchantAmount,
            'total_amount' => $totalAmount,
            'transfer_name' => $transferName,
            'transfer_iban' => $transferIban,
            'paytr_token' => $token,
        ];

        $response = Http::asForm()->post('https://www.paytr.com/odeme/platform/transfer', $postValues);
        $data = $response->json();

        if (!$response->successful() || !is_array($data) || ($data['status'] ?? null) !== 'success') {
            throw new RuntimeException($data['err_msg'] ?? $data['reason'] ?? 'PayTR pazaryeri aktarımı başarısız.');
        }

        return $data + ['request_payload' => $postValues];
    }

    private function resolveUserIp(PaytrSetting $settings, Request $request): string
    {
        $configuredIp = $this->clean($settings->client_ip);
        if (filter_var($configuredIp, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            return $configuredIp;
        }

        $candidates = [
            $request->header('CF-Connecting-IP'),
            $request->header('X-Forwarded-For'),
            $request->server('HTTP_X_FORWARDED_FOR'),
            $request->ip(),
            $request->server('REMOTE_ADDR'),
        ];

        foreach ($candidates as $candidate) {
            foreach (preg_split('/\s*,\s*/', (string) $candidate) as $value) {
                $value = $this->clean($value);
                if (filter_var($value, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
                    return $value;
                }
            }
        }

        return '127.0.0.1';
    }

    private function resolveBasketTitle(PaytrPaymentSession $session, User $psychologist): string
    {
        if ($session->payment_type === 'room_donation') {
            return $psychologist->name . ' oda bagisi';
        }

        if ($session->service_area_title) {
            return $psychologist->name . ' - ' . $session->service_area_title;
        }

        return $psychologist->name . ' seans odemesi';
    }
}
