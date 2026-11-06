<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomReminder extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'room_id',
        'reminder_sent_at',
        'created_via',
    ];

    protected $casts = [
        'reminder_sent_at' => 'datetime',
    ];

    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
