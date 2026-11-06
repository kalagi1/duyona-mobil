<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationCampaign extends Model
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $fillable = [
        'id','admin_id','title','body','category','audience','target_type','target_value',
        'scheduled_at','status','sent_count','failed_count','started_at','completed_at',
    ];
    protected $casts = [
        'scheduled_at'=>'datetime','started_at'=>'datetime','completed_at'=>'datetime',
        'sent_count'=>'integer','failed_count'=>'integer',
    ];
}
