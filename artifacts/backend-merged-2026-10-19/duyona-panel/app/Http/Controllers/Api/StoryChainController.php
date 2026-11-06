<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Services\StoryAccess;
use Illuminate\Http\Request;

class StoryChainController extends Controller
{
    public static function sticker(?array $interactions): ?array
    {
        return collect($interactions['items'] ?? [])->pluck('content')->firstWhere('kind', 'chain');
    }

    public static function root(Story $entry, int $viewer): Story
    {
        $access = app(StoryAccess::class);
        abort_unless($access->canView($viewer, $entry), 404);
        $sticker = self::sticker($entry->interactions);
        abort_unless($sticker, 404);
        if (!isset($sticker['sourceStoryId'])) {
            return $entry;
        }
        $root = Story::find($entry->chain_root_id);
        abort_unless($root && $access->canView($viewer, $root), 404);
        return $root;
    }

    public static function canJoin(Story $root, int $viewer): bool
    {
        return !Story::where('chain_root_id', $root->id)->where('user_id', $viewer)->exists();
    }

    public function show(Request $request, Story $story)
    {
        $data = $request->validate(['cursor' => 'sometimes|integer|min:0']);
        $viewer = (int) $request->user()->id;
        $root = self::root($story, $viewer);
        $canJoin = self::canJoin($root, $viewer);
        $rows = app(StoryAccess::class)->visibleTo(
            Story::where(fn ($query) => $query->whereKey($root->id)->orWhere('chain_root_id', $root->id)),
            $viewer
        )->where('id', '>', $data['cursor'] ?? 0)->orderBy('id')->limit(31)
            ->with('user:id,name,username,avatar_url,profile_image')->get();

        return response()->json([
            'prompt' => self::sticker($root->interactions)['label'],
            'join_label' => self::sticker($root->interactions)['label'],
            'can_join' => $canJoin,
            'join_status' => $canJoin ? 'available' : 'joined',
            'next_cursor' => $rows->count() > 30 ? $rows[29]->id : null,
            'participants' => $rows->take(30)->map(fn (Story $row) => [
                'story_id' => $row->id, 'user_id' => $row->user_id,
                'name' => $row->user->username ?: $row->user->name,
                'avatar_url' => $row->user->avatar_url,
                'profile_image' => $row->user->profile_image,
            ])->values(),
        ])->header('Cache-Control', 'private, no-store');
    }
}
