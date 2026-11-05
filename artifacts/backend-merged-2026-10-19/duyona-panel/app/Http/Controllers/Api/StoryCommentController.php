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

        abort_unless(app(\App\Services\StoryAccess::class)->canReply((int)$request->user()->id,$story),403);
        $data = $request->validate([
            'body' => 'required|string|max:1200',
        ]);

        $comment = StoryComment::query()->create([
            'story_id' => $story->id,
            'user_id' => $request->user()->id,
            'body' => $data['body'],
        ]);

        $comment->load('user:id,name,username,profile_image,avatar_url');

        app(\App\Services\StoryNotifications::class)->enqueue($story,'comment',(int)$request->user()->id,(int)$story->user_id,'comment:'.$comment->id,['comment_id'=>$comment->id]);

        return response()->json($comment, 201);
    }

    private function canAccessStory(int $viewerId, Story $story): bool
    {
        return app(\App\Services\StoryAccess::class)->canView($viewerId,$story);
    }
}
