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
        'caption',
        'audience',
        'visibility',
        'privacy',
        'close_friends_only',
        'expires_at',
    ];

    protected $casts = [
        'expires_at' => 'datetime',
        'close_friends_only' => 'boolean',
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
