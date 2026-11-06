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
        'quoted_post_id',
        'caption',
        'title',
        'tags',
        'reposts_allowed',
        'user_tags',
        'location',
        'agenda_id',
        'music_path',
        'music_duration_seconds',
        'video_path',
        'video_duration_seconds',
        'is_anonymous',
        'comments_closed',
        'hide_likes',
        'is_archived',
    ];

    protected $casts = [
        'tags' => 'array',
        'reposts_allowed' => 'boolean',
        'user_tags' => 'array',
        'music_duration_seconds' => 'integer',
        'video_duration_seconds' => 'integer',
        'is_anonymous' => 'boolean',
        'comments_closed' => 'boolean',
        'hide_likes' => 'boolean',
        'is_archived' => 'boolean',
    ];

    protected $hidden = ['quotedPost'];
    public function quotedPost() { return $this->belongsTo(self::class, 'quoted_post_id'); }
    public function quotes() { return $this->hasMany(self::class, 'quoted_post_id'); }

    public function reposts() { return $this->hasMany(PostRepost::class); }

    public function scopeVisibleTo($query, int $viewerId)
    {
        return $query->where('is_archived', false)
            ->whereHas('user', function ($user) use ($viewerId) {
                $user->where(function ($audience) use ($viewerId) {
                    $audience->where('users.id', $viewerId)
                        ->orWhere('is_private_account', false)
                        ->orWhereExists(function ($follow) use ($viewerId) {
                            $follow->selectRaw('1')->from('user_follows')
                                ->whereColumn('followed_id', 'users.id')
                                ->where('follower_id', $viewerId)->where('status', 'accepted');
                        });
                });
            })
            ->whereNotIn('user_id', UserBlock::where('blocker_id', $viewerId)->select('blocked_user_id'))
            ->whereNotIn('user_id', UserBlock::where('blocked_user_id', $viewerId)->select('blocker_id'));
    }

    public function scopeRepostable($query) {
        return $query->where('reposts_allowed', true)->where('is_archived', false)->where('is_anonymous', false)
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
