<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Message extends Model
{
    protected $guarded = [];

    public function receiver(){
        return $this->hasOne(User::class,"id","receiver_id");
    }

    public function sender(){
        return $this->hasOne(User::class,"id","sender_id");
    }
}
