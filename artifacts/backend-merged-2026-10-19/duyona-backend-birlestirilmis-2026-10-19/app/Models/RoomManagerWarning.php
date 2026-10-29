<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomManagerWarning extends Model
{
    use HasFactory;

    protected $fillable = [
        'reporter_id',
        'manager_user_id',
        'room_id',
        'room_title',
        'manager_username',
        'manager_name',
        'description',
        'reason',
        'type',
        'category',
        'source',
        'status',
        'resolved_at',
        'resolved_by',
        'resolution_note',
    ];

    protected $casts = [
        'resolved_at' => 'datetime',
    ];

    public function reporter()
    {
        return $this->belongsTo(User::class, 'reporter_id');
    }

    public function manager()
    {
        return $this->belongsTo(User::class, 'manager_user_id');
    }

    public function room()
    {
        return $this->belongsTo(Room::class, 'room_id');
    }

    public function resolver()
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
