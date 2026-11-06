<?php
namespace App\Services;
use App\Models\{Post, UserBlock};
class PostRepostService {
    public function blockedIds(int $viewerId) {
        return UserBlock::where('blocker_id', $viewerId)->pluck('blocked_user_id')
            ->merge(UserBlock::where('blocked_user_id', $viewerId)->pluck('blocker_id'))->unique();
    }
    public function enrich($query, int $viewerId, $reposterIds = null) {
        $query->withCount('reposts')->withExists(['reposts as reposted_by_me' => fn ($q) => $q->where('user_id', $viewerId)]);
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
        $repost = $post->relationLoaded('reposts') ? $post->reposts->first() : null;
        return [
            'reposts_count' => (int) ($post->reposts_count ?? 0),
            'reposted_by_me' => (bool) ($post->reposted_by_me ?? false),
            'can_repost' => !$post->is_archived && !$post->is_anonymous && $post->user && !$post->user->is_private_account
                && !in_array(Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST, $post->tags ?? [], true),
            'story_resharing_available' => app(StoryResharing::class)->available(),
            'reposted_by' => $repost?->user ? ['id'=>$repost->user->id, 'name'=>$repost->user->name, 'username'=>$repost->user->username, 'profile_image'=>$repost->user->profile_image, 'avatar_url'=>$repost->user->avatar_url] : null,
            'reposted_at' => $repost?->created_at?->toISOString(),
        ];
    }
}
