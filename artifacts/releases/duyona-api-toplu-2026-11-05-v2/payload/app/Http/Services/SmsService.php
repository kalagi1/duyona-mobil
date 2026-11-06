<?php

namespace App\Http\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class SmsService
{
    protected $baseUrl;
    protected $email;
    protected $password;
    protected $clientId;
    protected $clientSecret;

    public function __construct()
    {
        $this->baseUrl = config('services.smartmessage.base_url');
        $this->email = config('services.smartmessage.email');
        $this->password = config('services.smartmessage.password');
        $this->clientId = config('services.smartmessage.clientId');
        $this->clientSecret = config('services.smartmessage.clientSecret');
    }
    public function getToken()
    {
        $response = Http::post("{$this->baseUrl}/openId/user/authenticate", [
            'email' => $this->email,
            'password' => $this->password,
            'clientId' => $this->clientId,
            'clientSecret' => $this->clientSecret,
        ]);
        if ($response->successful()) {
            $token = $response->json('accessToken');
            if (is_string($token) && trim($token) !== '') {
                return $token;
            }
        }

        Log::error('SmartMessage token alınamadı', ['status' => $response->status()]);
        return null;
    }

    public function sendSms($to, $message)
    {
        $token = $this->getToken();
        if (!$token) return false;
        $response = Http::withToken($token)
            ->post("https://api.smartmessage.com/campaign/transactional/sms/sendBulk", [
                "smsContent" => $message,
                'transactionId' => '0197f44c-928e-7643-893c-2869e3bdd6b9',
                "recipients" => [
                    [
                        "phoneNumber" => $to
                    ]
                ]
            ]);
        if ($response->successful()) {
            return $response->json();
        }

        Log::error('SMS gönderilemedi', ['status' => $response->status()]);
        return false;
    }
}