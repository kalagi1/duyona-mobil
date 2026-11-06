<?php
namespace App\Services;
use App\Models\{Post, UserBlock};
class PostRepostService {
    public function blockedIds(int $viewerId) {
        return UserBlock::where('blocker_id', $viewerId)->pluck('blocked_user_id')
            ->merge(UserBlock::where('blocked_user_id', $viewerId)->pluck('blocker_id'))->unique();
    }
    public function enrich($query, int $viewerId, $reposterIds = null) {
        $query->with(['quotedPost.user', 'quotedPost.media', 'quotedPost.quotedPost.user', 'quotedPost.quotedPost.media'])->withCount(['reposts', 'quotes'])->withExists(['reposts as reposted_by_me' => fn ($q) => $q->where('user_id', $viewerId)]);
        if ($reposterIds !== null) {
            $ids = collect($reposterIds)->diff($this->blockedIds($viewerId))->values();
            $eligible = fn ($q) => $q->whereIn('user_id', $ids)->whereHas('post', fn ($p) => $p->repostable())->whereHas('user');
            $query->with(['reposts' => fn ($q) => $eligible($q)->with('user:id,name,username,profile_image,avatar_url')->orderByDesc('created_at')->orderByDesc('id')->limit(1)])
                ->withMax(['reposts as last_reposted_at' => $eligible], 'created_at')
                ->orderByRaw('COALESCE(last_reposted_at, posts.created_at) DESC')->orderByDesc('posts.id');
        }
        return $query;
    }
    public function metadata(Post $post): array {
        if (!isset($post->reposts_count)) $post->loadCount('reposts');
        if (!isset($post->quotes_count)) $post->loadCount('quotes');
        if (!isset($post->reposted_by_me) && auth()->id()) $post->reposted_by_me = $post->reposts()->where('user_id', auth()->id())->exists();
        $repost = $post->relationLoaded('reposts') ? $post->reposts->first() : null;
        return [
            'reposts_count' => (int) ($post->reposts_count ?? 0) + (int) ($post->quotes_count ?? 0),
            'quotes_count' => (int) ($post->quotes_count ?? 0),
            'is_quote' => (bool) $post->quoted_post_id,
            'quoted_post_id' => $post->quoted_post_id,
            'quoted_post' => $this->quotePreview($post),
            'reposted_by_me' => (bool) ($post->reposted_by_me ?? false),
            'can_repost' => ($post->reposts_allowed ?? true) && !$post->is_archived && !$post->is_anonymous && $post->user && !$post->user->is_private_account
                && !in_array(Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST, $post->tags ?? [], true),
            'story_resharing_available' => app(StoryResharing::class)->available(),
            'reposted_by' => $repost?->user ? ['id'=>$repost->user->id, 'name'=>$repost->user->name, 'username'=>$repost->user->username, 'profile_image'=>$repost->user->profile_image, 'avatar_url'=>$repost->user->avatar_url] : null,
            'reposted_at' => $repost?->created_at?->toISOString(),
        ];
    }
    private function quotePreview(Post $post, int $remaining = 2, array $visited = []): ?array {
        if (!$post->quoted_post_id || $remaining <= 0) return null;
        $visited[] = (int) $post->id;
        if (in_array((int) $post->quoted_post_id, $visited, true)) return null;
        $viewerId = (int) auth()->id();
        $original = $post->quotedPost;
        if (!$original || !Post::whereKey($original->id)->repostable()->exists()) return null;
        if ($this->blockedIds($viewerId)->contains($original->user_id)) return null;
        if (\App\Models\PostHide::where('user_id', $viewerId)->where('post_id', $original->id)->exists()) return null;
        $original->loadMissing('user', 'media');
        return [
            'id' => $original->id,
            'is_quote' => (bool) $original->quoted_post_id,
            'quoted_post_id' => $original->quoted_post_id,
            'quote_chain_truncated' => $remaining === 1 && (bool) $original->quoted_post_id,
            'quoted_post' => $remaining > 1 ? $this->quotePreview($original, $remaining - 1, $visited) : null,
            'caption' => $original->caption, 'created_at' => $original->created_at,
            'user' => ['id' => $original->user->id, 'name' => $original->user->name,
                'username' => $original->user->username, 'profile_image' => $original->user->profile_image,
                'avatar_url' => $original->user->avatar_url],
            'media' => $original->media->map(fn ($media) => ['id' => $media->id, 'path' => $media->path, 'type' => $media->type])->all(),
            'video_path' => $original->video_path, 'music_path' => $original->music_path,
        ];
    }

}
