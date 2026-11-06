<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class DirectMessage extends Model
{
    use HasFactory;

    protected $fillable = [
        'story_id', 'client_message_id', 'request_hash',
        'conversation_id',
        'user_id',
        'message',
        'attachment_path',
        'attachment_type',
        'attachment_name',
        'attachment_size',
        'reply_to_id',
        'deleted_at',
    ];

    protected $casts = [
        'deleted_at' => 'datetime',
    ];

    protected $appends = [
        'attachment_url',
    ];

    public function conversation()
    {
        return $this->belongsTo(DirectConversation::class, 'conversation_id');
    }

    public function replyTo()
    {
        return $this->belongsTo(DirectMessage::class, 'reply_to_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function getAttachmentUrlAttribute(): ?string
    {
        if (!$this->attachment_path || $this->deleted_at) {
            return null;
        }

        return Storage::disk('public')->url($this->attachment_path);
    }
}
