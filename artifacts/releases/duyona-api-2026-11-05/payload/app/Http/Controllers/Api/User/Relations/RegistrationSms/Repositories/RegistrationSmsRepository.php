<?php 

namespace App\Http\Controllers\Api\User\Relations\RegistrationSms\Repositories;

use App\Models\RegistrationSms;
use Illuminate\Support\Facades\Log;

class RegistrationSmsRepository
{
    private $model;

    public function __construct(RegistrationSms $model)
    {
        $this->model = $model;
    }

    public function createRegistrationSms(string $phone, string $smsCode)
    {
        try {
            return $this->model->create([
                "phone" => $phone,
                "sms_code" => $smsCode,
            ]);
        } catch (\Exception $e) {
            Log::error('Error creating registration SMS: ' . $e->getMessage());
            return null;
        }
    }

    public function findRegistrationSmsByPhone($phone)
    {
        try {
            return $this->model->where('phone', $phone)->first();
        } catch (\Exception $e) {
            Log::error('Error finding registration SMS by phone: ' . $e->getMessage());
            return null;
        }
    }
}   