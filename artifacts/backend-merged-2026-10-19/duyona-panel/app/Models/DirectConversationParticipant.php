<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DirectConversationParticipant extends Model
{
    use HasFactory;

    protected $fillable = [
        'conversation_id',
        'user_id',
        'last_read_at',
        'hidden_at',
        'is_muted',
    ];

    protected $casts = [
        'last_read_at' => 'datetime',
        'hidden_at' => 'datetime',
        'is_muted' => 'boolean',
    ];

    public function conversation()
    {
        return $this->belongsTo(DirectConversation::class, 'conversation_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
