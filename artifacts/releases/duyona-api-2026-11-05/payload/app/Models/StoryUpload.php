<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
class StoryUpload extends Model {
    protected $guarded = [];
    protected $casts = ['metadata'=>'array','expires_at'=>'datetime','published_at'=>'datetime'];
}
