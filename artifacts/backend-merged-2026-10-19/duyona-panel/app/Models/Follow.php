<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Follow extends Model
{
    protected $fillable = [
        'follower_id',
        'following_id',
        'following_status', // 0: pending, 1: accepted
    ];

    public function following(){
        return $this->hasOne(User::class,"id","following_id");
    }
}
