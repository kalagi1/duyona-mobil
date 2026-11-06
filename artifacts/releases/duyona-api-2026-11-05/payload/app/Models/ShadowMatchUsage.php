<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ShadowMatchUsage extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'matched_user_id',
        'match_id',
        'room_id',
        'matched_at',
    ];

    protected $casts = [
        'matched_at' => 'datetime',
    ];
}
