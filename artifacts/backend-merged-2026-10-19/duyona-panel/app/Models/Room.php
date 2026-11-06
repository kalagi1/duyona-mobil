<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Room extends Model
{
    use HasFactory;

    protected $fillable = [
        'room_id',
        'room_title',
        'description',
        'category_id',
        'user_id',
        'tags',
        'max_participants',
        'room_cover',
        'allow_anonymous',
        'room_mode',
        'scheduled_at',
        'host_reminder_sent_at',
        'join_window_opened_at',
        'is_ended',
        'allow_mic',
        'allow_questions',
        'allow_donation',
        'owner_left_at',
        'ended_reason',
    ];

    protected $casts = [
        'tags' => 'array',
        'max_participants' => 'integer',
        'allow_anonymous' => 'boolean',
        'scheduled_at' => 'datetime',
        'host_reminder_sent_at' => 'datetime',
        'join_window_opened_at' => 'datetime',
        'is_ended' => 'boolean',
        'allow_mic' => 'boolean',
        'allow_questions' => 'boolean',
        'allow_donation' => 'boolean',
        'owner_left_at' => 'datetime',
    ];

    public function isDemoRoom(): bool
    {
        return str_starts_with((string) $this->room_id, 'demo-live-');
    }

    public function demoExpiresAt(): ?\Illuminate\Support\Carbon
    {
        return $this->isDemoRoom() && $this->created_at ? $this->created_at->copy()->addMinutes(20) : null;
    }

    public function isOpenDemoRoom(): bool
    {
        return $this->isDemoRoom() && !$this->is_ended && $this->demoExpiresAt()?->isFuture();
    }

    public function isAwaitingScheduledStart(): bool
    {
        return $this->room_mode === 'planned'
            && (!$this->join_window_opened_at || ($this->scheduled_at && $this->scheduled_at->isFuture()));
    }

    public function category()
    {
        return $this->belongsTo(RoomCategory::class, 'category_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }


    public function joinRequests()
    {
        return $this->hasMany(RoomJoinRequest::class);
    }

    public function reminders()
    {
        return $this->hasMany(RoomReminder::class);
    }
}

