<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RoomQuestion extends Model
{
    protected $fillable = ['room_id', 'user_id', 'client_question_id', 'question', 'sender_name'];
}
