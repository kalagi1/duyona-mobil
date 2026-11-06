<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomJoinRequest extends Model
{
    use HasFactory;

    protected $fillable = [
        'room_id',
        'requester_id',
        'status',
        'is_anonymous',
        'approved_at',
        'rejected_at',
    ];

    protected $casts = [
        'is_anonymous' => 'boolean',
        'approved_at' => 'datetime',
        'rejected_at' => 'datetime',
    ];

    public function room()
    {
        return $this->belongsTo(Room::class);
    }

    public function requester()
    {
        return $this->belongsTo(User::class, 'requester_id');
    }
}
