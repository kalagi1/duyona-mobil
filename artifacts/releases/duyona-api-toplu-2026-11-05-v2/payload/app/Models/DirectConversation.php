<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DirectConversation extends Model
{
    use HasFactory;

    protected $fillable = [
        'created_by_user_id',
        'is_request',
        'is_group',
        'name',
        'description',
        'avatar_path',
    ];

    protected $casts = [
        'is_request' => 'boolean',
        'is_group' => 'boolean',
    ];

    public function participants()
    {
        return $this->hasMany(DirectConversationParticipant::class, 'conversation_id');
    }

    public function messages()
    {
        return $this->hasMany(DirectMessage::class, 'conversation_id');
    }
}
