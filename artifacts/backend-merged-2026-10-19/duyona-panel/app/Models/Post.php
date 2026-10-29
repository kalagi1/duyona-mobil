<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Post extends Model
{
    use HasFactory;

    public const COMMUNITY_TAG_WEB_PSYCHOLOGIST = '__web_psychologist_community__';

    protected $fillable = [
        'user_id',
        'caption',
        'title',
        'tags',
        'location',
        'agenda_id',
        'music_path',
        'music_duration_seconds',
        'is_anonymous',
        'comments_closed',
        'hide_likes',
        'is_archived',
    ];

    protected $casts = [
        'tags' => 'array',
        'music_duration_seconds' => 'integer',
        'is_anonymous' => 'boolean',
        'comments_closed' => 'boolean',
        'hide_likes' => 'boolean',
        'is_archived' => 'boolean',
    ];

    public function reposts() { return $this->hasMany(PostRepost::class); }

    public function scopeRepostable($query) {
        return $query->where('is_archived', false)->where('is_anonymous', false)
            ->whereHas('user', fn ($q) => $q->where('is_private_account', false))
            ->where(fn ($q) => $q->whereNull('tags')->orWhereJsonDoesntContain('tags', self::COMMUNITY_TAG_WEB_PSYCHOLOGIST));
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function media()
    {
        return $this->hasMany(PostMedia::class)->orderBy('sort_order');
    }

    public function likes()
    {
        return $this->hasMany(PostLike::class);
    }

    public function comments()
    {
        return $this->hasMany(PostComment::class);
    }

    public function saves()
    {
        return $this->hasMany(PostSave::class);
    }

    public function hides()
    {
        return $this->hasMany(PostHide::class);
    }
}
