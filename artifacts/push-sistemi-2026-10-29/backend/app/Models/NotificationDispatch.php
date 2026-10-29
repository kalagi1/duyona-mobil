<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationDispatch extends Model
{
    protected $fillable = [
        'user_id', 'category', 'dedupe_key', 'status', 'source_type', 'source_id', 'opened_at',
    ];

    protected $casts = ['opened_at' => 'datetime'];
}
