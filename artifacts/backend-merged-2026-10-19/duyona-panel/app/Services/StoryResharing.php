<?php

namespace App\Services;

use App\Models\{Post, Story};
use Illuminate\Support\Facades\Schema;

class StoryResharing
{
    public function available(): bool
    {
        return Schema::hasColumns('stories', ['resharing_allowed', 'reshare_source']);
    }

    public function canShareStory(int $viewer, Story $story): bool
    {
        if (!app(StoryAccess::class)->canView($viewer, $story)) return false;
        return $this->canShareVisibleStory($viewer, $story);
    }

    public function canShareVisibleStory(int $viewer, Story $story): bool
    {
        if ((int) $story->user_id === $viewer || $story->resharing_allowed) return true;

        foreach ($story->interactions['items'] ?? [] as $item) {
            if (($item['content']['kind'] ?? null) === 'mention' && (int) $item['content']['userId'] === $viewer) return true;
            foreach ($item['mentions'] ?? [] as $mention) {
                if ((int) $mention['userId'] === $viewer) return true;
            }
        }

        return false;
    }

    public function target(int $viewer, array $source, ?int $publisher = null): ?array
    {
        if ($source['kind'] === 'post') {
            if (!Schema::hasColumn('posts', 'reposts_allowed')) return null;
            $posts = Post::query()->whereKey($source['id'])->repostable()->visibleTo($viewer);
            if ($publisher !== null) $posts->visibleTo($publisher);
            return $posts->exists() ? ['kind' => 'post', 'id' => (int) $source['id']] : null;
        }

        $story = Story::find($source['id']);
        if (!$story || !$this->canShareStory($publisher ?? $viewer, $story)
            || !app(StoryAccess::class)->canView($viewer, $story)) return null;
        return ['kind' => 'story', 'id' => $story->id, 'userId' => (int) $story->user_id];
    }
}
