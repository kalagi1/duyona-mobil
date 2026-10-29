<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class NetgsmSetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'enabled',
        'api_url',
        'user_code',
        'password',
        'msg_header',
        'app_name',
    ];

    protected $casts = [
        'enabled' => 'boolean',
    ];
}
