<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationContent extends Model
{
    protected $table = 'notification_content_pool';
    protected $fillable = ['created_by','title','body','screen_path','interest_tags','is_active','last_sent_at'];
    protected $casts = ['interest_tags'=>'array','is_active'=>'boolean','last_sent_at'=>'datetime'];
}
