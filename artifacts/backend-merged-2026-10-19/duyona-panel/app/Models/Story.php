<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Story extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'media_path',
        'media_type',
        'caption', 'interactions',
        'chain_root_id', 'captions', 'resharing_allowed', 'reshare_source',
        'audience',
        'visibility',
        'privacy',
        'close_friends_only',
        'expires_at',
        'media_disk','media_storage_path','cover_storage_path','sequence_id','sequence_index',
    ];

    protected $hidden = ['media_storage_path','cover_storage_path','reshare_source'];

    public function getMediaPathAttribute($value) { return $this->exists ? url('/api/stories/'.$this->id.'/media') : $value; }
    protected $appends = ['cover_url'];
    public function getCoverUrlAttribute() { return $this->cover_storage_path ? url('/api/stories/'.$this->id.'/cover') : null; }

    protected $casts = [
        'resharing_allowed' => 'boolean',
        'reshare_source' => 'array',
        'expires_at' => 'datetime',
        'interactions' => 'array', 'captions'=>'array',
        'close_friends_only' => 'boolean',
        'sequence_index' => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function views()
    {
        return $this->hasMany(StoryView::class);
    }

    public function likes()
    {
        return $this->hasMany(StoryLike::class);
    }

    public function comments()
    {
        return $this->hasMany(StoryComment::class);
    }
}
