<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class LivekitSetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'api_key',
        'api_secret',
        'ws_url',
        'max_participants',
        'idle_timeout',
        'video_quality',
        'token_ttl',
        'auto_record',
        'noise_cancellation',
        'background_blur',
        'screen_share',
        'ip_restriction',
    ];

    protected $casts = [
        'max_participants' => 'integer',
        'idle_timeout' => 'integer',
        'token_ttl' => 'integer',
        'auto_record' => 'boolean',
        'noise_cancellation' => 'boolean',
        'background_blur' => 'boolean',
        'screen_share' => 'boolean',
        'ip_restriction' => 'boolean',
    ];
}
