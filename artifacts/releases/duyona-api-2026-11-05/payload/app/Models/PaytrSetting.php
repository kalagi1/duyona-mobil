<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PaytrSetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'enabled',
        'merchant_id',
        'merchant_key',
        'merchant_salt',
        'test_mode',
        'debug_on',
        'no_installment',
        'max_installment',
        'currency',
        'timeout_limit',
        'client_ip',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'test_mode' => 'boolean',
        'debug_on' => 'boolean',
        'no_installment' => 'boolean',
        'max_installment' => 'integer',
        'timeout_limit' => 'integer',
    ];
}
