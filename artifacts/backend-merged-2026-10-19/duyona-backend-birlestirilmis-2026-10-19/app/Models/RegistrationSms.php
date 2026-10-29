<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RegistrationSms extends Model
{
    //

    protected $fillable = [
        'phone',
        'sms_code',
    ];
}
