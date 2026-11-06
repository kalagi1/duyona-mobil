<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CalendarSlot extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'date',
        'hour',
        'status',
        'client_name',
        'note',
    ];

    protected $casts = [
        'date' => 'date',
    ];
}
