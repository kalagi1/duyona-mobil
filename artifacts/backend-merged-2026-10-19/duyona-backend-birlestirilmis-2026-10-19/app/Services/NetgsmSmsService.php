<?php

namespace App\Services;

use App\Models\NetgsmSetting;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class NetgsmSmsService
{
    public function sendVerificationCode(string $phone, string $code): array
    {
        return $this->sendOtp($phone, 'Duyona doğrulama kodunuz: ' . $code, false);
    }

    public function sendTestMessage(string $phone, string $message): array
    {
        return $this->sendBulkSms($phone, $message, true);
    }

    public function sendMessage(string $phone, string $message): array
    {
        return $this->sendBulkSms($phone, $message, false);
    }

    private function sendOtp(string $phone, string $message, bool $isTest): array
    {
        $settings = NetgsmSetting::query()->first();

        if (!$settings || !$settings->enabled) {
            return [
                'success' => false,
                'message' => 'NetGSM ayarlari aktif degil.',
            ];
        }

        $normalizedPhone = $this->normalizePhone($phone);
        if ($normalizedPhone === null) {
            return [
                'success' => false,
                'message' => 'Telefon numarasi gecersiz.',
            ];
        }

        $normalizedMessage = $this->normalizeOtpMessage($message);
        if ($normalizedMessage === null) {
            return [
                'success' => false,
                'message' => 'OTP mesaji gecersiz.',
                'detail' => 'Mesaj bos olamaz ve 155 karakteri asmamalidir.',
            ];
        }

        $payload = [
            'msgheader' => $settings->msg_header,
            'appname' => $settings->app_name,
            'msg' => $normalizedMessage,
            'no' => $normalizedPhone,
        ];

        $attempts = [
            ['label' => 'tls12', 'options' => ['curl' => [CURLOPT_SSLVERSION => CURL_SSLVERSION_TLSv1_2]]],
            ['label' => 'tls12_insecure', 'options' => ['verify' => false, 'curl' => [CURLOPT_SSLVERSION => CURL_SSLVERSION_TLSv1_2]]],
        ];

        $lastError = null;

        foreach ($attempts as $attempt) {
            try {
                $response = Http::withOptions($attempt['options'])
                    ->withBasicAuth($settings->user_code, $settings->password)
                    ->asJson()
                    ->acceptJson()
                    ->timeout(20)
                    ->post('https://api.netgsm.com.tr/sms/rest/v2/otp', $payload);

                $body = trim((string) $response->body());
                $json = $response->json();
                $jobId = is_array($json) ? ($json['jobid'] ?? $json['jobId'] ?? null) : null;
                $isSuccess = $response->successful()
                    && is_array($json)
                    && ($json['code'] ?? null) === '00'
                    && !empty($jobId);

                return [
                    'success' => $isSuccess,
                    'message' => $isSuccess
                        ? ($isTest ? 'Test OTP SMS kuyruga alindi.' : 'Kod gonderildi.')
                        : ($isTest ? 'Test OTP SMS gonderimi basarisiz.' : 'NetGSM OTP SMS gonderimi basarisiz.'),
                    'status' => $response->status(),
                    'raw_body' => $body,
                    'parsed' => $json,
                    'detail' => $this->describeResponse($response->status(), $json, $body),
                    'response' => $jobId ?? $body,
                    'attempt' => $attempt['label'],
                ];
            } catch (\Throwable $e) {
                $lastError = $e;
                Log::warning('NetGSM OTP SMS attempt failed.', [
                    'phone' => $normalizedPhone,
                    'attempt' => $attempt['label'],
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::error('NetGSM OTP SMS exception.', [
            'phone' => $normalizedPhone,
            'error' => $lastError?->getMessage(),
        ]);

        return [
            'success' => false,
            'message' => $isTest ? 'NetGSM test servisine baglanilamadi.' : 'NetGSM servisine baglanilamadi.',
            'detail' => $lastError?->getMessage(),
        ];
    }

    private function sendBulkSms(string $phone, string $message, bool $isTest): array
    {
        $settings = NetgsmSetting::query()->first();

        if (!$settings || !$settings->enabled) {
            return [
                'success' => false,
                'message' => 'NetGSM ayarlari aktif degil.',
            ];
        }

        $normalizedPhone = $this->normalizePhone($phone);
        if ($normalizedPhone === null) {
            return [
                'success' => false,
                'message' => 'Telefon numarasi gecersiz.',
            ];
        }

        $normalizedMessage = $this->normalizeBulkMessage($message);
        if ($normalizedMessage === null) {
            return [
                'success' => false,
                'message' => 'SMS mesaji gecersiz.',
                'detail' => 'Mesaj bos olamaz ve 1000 karakteri asmamalidir.',
            ];
        }

        $xmlPayload = $this->buildBulkSmsXml(
            userCode: (string) $settings->user_code,
            password: (string) $settings->password,
            header: (string) $settings->msg_header,
            message: $normalizedMessage,
            phone: $normalizedPhone
        );

        $response = Http::withOptions([
            'verify' => false,
        ])
            ->withHeaders([
                'Content-Type' => 'text/xml; charset=UTF-8',
            ])
            ->timeout(20)
            ->send('POST', $this->resolveBulkSmsUrl($settings->api_url), [
                'body' => $xmlPayload,
            ]);

        $body = trim((string) $response->body());
        $parts = preg_split('/\s+/', $body) ?: [];
        $code = $parts[0] ?? null;
        $jobId = $parts[1] ?? null;

        $isSuccess = $response->successful() && in_array($code, ['00', '01', '02'], true);

        return [
            'success' => $isSuccess,
            'message' => $isSuccess
                ? ($isTest ? 'Test Toplu SMS kuyruga alindi.' : 'SMS gonderildi.')
                : ($isTest ? 'Test Toplu SMS gonderimi basarisiz.' : 'Toplu SMS gonderimi basarisiz.'),
            'status' => $response->status(),
            'raw_body' => $body,
            'code' => $code,
            'response' => $jobId,
            'detail' => $this->describeBulkResponse($code, $body),
        ];
    }

    private function buildBulkSmsXml(string $userCode, string $password, string $header, string $message, string $phone): string
    {
        $escapedUserCode = htmlspecialchars($userCode, ENT_XML1 | ENT_COMPAT, 'UTF-8');
        $escapedPassword = htmlspecialchars($password, ENT_XML1 | ENT_COMPAT, 'UTF-8');
        $escapedHeader = htmlspecialchars($header, ENT_XML1 | ENT_COMPAT, 'UTF-8');
        $escapedPhone = htmlspecialchars($phone, ENT_XML1 | ENT_COMPAT, 'UTF-8');

        return <<<XML
<?xml version="1.0" encoding="UTF-8"?>
<mainbody>
  <header>
    <company dil="TR">Netgsm</company>
    <usercode>{$escapedUserCode}</usercode>
    <password>{$escapedPassword}</password>
    <type>1:n</type>
    <msgheader>{$escapedHeader}</msgheader>
    <encoding>TR</encoding>
    <filter>0</filter>
  </header>
  <body>
    <msg><![CDATA[{$message}]]></msg>
    <no>{$escapedPhone}</no>
  </body>
</mainbody>
XML;
    }

    private function resolveBulkSmsUrl(?string $configuredUrl): string
    {
        $url = trim((string) $configuredUrl);
        if ($url === '' || str_contains($url, '/otp')) {
            return 'https://api.netgsm.com.tr/sms/send/xml';
        }

        return $url;
    }

    private function describeBulkResponse(?string $code, string $body): string
    {
        $messages = [
            '20' => 'Mesaj metni hatali veya maksimum karakter sayisi asildi.',
            '30' => 'Gecersiz kullanici bilgisi veya API erisim izni hatasi.',
            '40' => 'Gonderici adi sistemde tanimli degil.',
            '50' => 'Abone hesabiniz ile IYS kontrollu gonderim yapilamiyor.',
            '51' => 'Aboneliginize tanimli IYS marka bilgisi bulunamadi.',
            '70' => 'Hatali sorgulama veya eksik parametre.',
            '80' => 'Gonderim sinir asimi.',
            '85' => 'Mukerrer gonderim sinir asimi.',
            '00' => 'SMS basariyla kuyruga alindi.',
            '01' => 'SMS kuyruga alindi. Baslangic tarihi duzeltildi.',
            '02' => 'SMS kuyruga alindi. Bitis tarihi duzeltildi.',
        ];

        if ($code && isset($messages[$code])) {
            return $messages[$code];
        }

        return $body !== '' ? $body : 'Bilinmeyen NetGSM cevabi.';
    }

    private function normalizePhone(string $phone): ?string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        if (str_starts_with($digits, '90') && strlen($digits) === 12) {
            return substr($digits, 2);
        }

        if (str_starts_with($digits, '0') && strlen($digits) === 11) {
            return substr($digits, 1);
        }

        if (strlen($digits) === 10) {
            return $digits;
        }

        return null;
    }

    private function describeResponse(int $status, ?array $json, string $body): string
    {
        if (is_array($json)) {
            $code = (string) ($json['code'] ?? '');
            $description = trim((string) ($json['description'] ?? ''));

            return match ($code) {
                '20' => '20 - Mesaj metni veya karakter siniri hatasi',
                '30' => '30 - Gecersiz kullanici, sifre, API yetkisi veya IP kisiti',
                '40', '41' => $code . ' - Gonderici adini kontrol edin',
                '50', '51', '52' => $code . ' - Gonderilen numarayi kontrol edin',
                '60' => '60 - Hesabinizda OTP SMS paketi tanimli degil',
                '70' => '70 - Hatali sorgulama, eksik veya yanlis parametre',
                '100' => '100 - Sistem hatasi',
                '00' => $description !== '' ? '00 - ' . $description : '00 - Basarili',
                default => $description !== '' ? ($code !== '' ? $code . ' - ' . $description : $description) : ($code !== '' ? $code : ('HTTP ' . $status)),
            };
        }

        $plain = trim(strip_tags($body));
        return $plain !== '' ? $plain : ('HTTP ' . $status);
    }

    private function normalizeOtpMessage(string $message): ?string
    {
        $message = trim($message);
        if ($message === '') {
            return null;
        }
        $message = trim(preg_replace('/\s+/', ' ', $message) ?? '');

        if ($message === '' || mb_strlen($message) > 155) {
            return null;
        }

        return $message;
    }

    private function normalizeBulkMessage(string $message): ?string
    {
        $message = trim(preg_replace('/\s+/', ' ', trim($message)) ?? '');

        if ($message === '' || mb_strlen($message) > 1000) {
            return null;
        }

        return $message;
    }
}
