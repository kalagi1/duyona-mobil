<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CloseFriend;
use App\Models\Story;
use App\Models\StoryComment;
use App\Models\UserFollow;
use App\Models\UserNotification;
use App\Services\ExpoPushService;
use Illuminate\Http\Request;

class StoryCommentController extends Controller
{
    public function index(Request $request, Story $story)
    {
        abort_unless($this->canAccessStory($request->user()->id, $story), 403, 'Bu story görüntülenemiyor.');

        $comments = StoryComment::query()
            ->where('story_id', $story->id)
            ->with('user:id,name,username,profile_image,avatar_url')
            ->orderBy('created_at')
            ->get();

        return response()->json($comments);
    }

    public function store(Request $request, Story $story)
    {
        abort_unless($this->canAccessStory($request->user()->id, $story), 403, 'Bu story için yorum izniniz yok.');

        $data = $request->validate([
            'body' => 'required|string|max:1200',
        ]);

        $comment = StoryComment::query()->create([
            'story_id' => $story->id,
            'user_id' => $request->user()->id,
            'body' => $data['body'],
        ]);

        $comment->load('user:id,name,username,profile_image,avatar_url');

        $actor = $request->user();
        if ((int) $story->user_id !== (int) $actor->id) {
            $storyCommentNotificationData = [
                'type' => 'story_comment',
                'story_id' => (int) $story->id,
                'story_user_id' => (int) $story->user_id,
                'comment_id' => (int) $comment->id,
                'actor_id' => (int) $actor->id,
                'actor_name' => (string) ($actor->name ?? 'Bir kullanıcı'),
                'actor_profile_image' => $actor->profile_image
                    ? 'storage/' . ltrim((string) $actor->profile_image, '/')
                    : null,
                'actor_avatar_url' => $actor->avatar_url,
            ];

            UserNotification::query()->create([
                'user_id' => (int) $story->user_id,
                'title' => ($actor->name ?? 'Bir kullanıcı') . ' storyine yorum yaptı',
                'body' => (string) $data['body'],
                'data' => $storyCommentNotificationData,
                'is_read' => false,
            ]);

            app(ExpoPushService::class)->sendPushToUser(
                (int) $story->user_id,
                ($actor->name ?? 'Bir kullanıcı') . ' storyine yorum yaptı',
                (string) $data['body'],
                $storyCommentNotificationData
            );
        }

        return response()->json($comment, 201);
    }

    private function canAccessStory(int $viewerId, Story $story): bool
    {
        if ($story->expires_at && $story->expires_at->isPast()) {
            return false;
        }

        if ((int) $story->user_id === $viewerId) {
            return true;
        }

        $isCloseFriends = (bool) $story->close_friends_only || in_array($story->audience, ['close_friends'], true);
        if ($isCloseFriends) {
            return CloseFriend::query()
                ->where('user_id', $story->user_id)
                ->where('friend_id', $viewerId)
                ->exists();
        }

        $isPrivate = (bool) optional($story->user)->is_private_account;
        if (!$isPrivate) {
            return true;
        }

        return UserFollow::query()
            ->where('follower_id', $viewerId)
            ->where('followed_id', $story->user_id)
            ->where('status', 'accepted')
            ->exists();
    }
}
