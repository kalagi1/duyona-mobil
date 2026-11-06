<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationDispatch extends Model
{
    protected $fillable = [
        'user_id', 'category', 'dedupe_key', 'status', 'source_type', 'source_id', 'opened_at', 'payload','notification_id','attempts','available_at','leased_until','push_claimed_at','delivered_at',
    ];

    protected $casts = ['opened_at'=>'datetime','payload'=>'array','notification_id'=>'integer','attempts'=>'integer','available_at'=>'datetime','leased_until'=>'datetime','push_claimed_at'=>'datetime','delivered_at'=>'datetime'];
}
