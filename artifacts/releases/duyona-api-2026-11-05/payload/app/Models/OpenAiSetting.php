<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OpenAiSetting extends Model
{
    use HasFactory;

    protected $table = 'open_ai_settings';

    protected $fillable = [
        'enabled',
        'api_key',
        'model',
        'system_prompt',
        'module_client_insight',
        'module_session_summary',
        'module_homework_suggestion',
        'module_risk_detection',
    ];

    protected $casts = [
        'enabled' => 'boolean',
        'api_key' => 'encrypted',
        'module_client_insight' => 'boolean',
        'module_session_summary' => 'boolean',
        'module_homework_suggestion' => 'boolean',
        'module_risk_detection' => 'boolean',
    ];
}
