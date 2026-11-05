<?php

namespace App\Http\Controllers\Api;

use App\Models\CloseFriend;
use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Models\StoryLike;
use App\Models\StoryView;
use App\Models\UserFollow;
use App\Models\UserNotification;
use App\Services\ContentModerationService;
use App\Services\ExpoPushService;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class StoryController extends Controller
{
    private const IMAGE_TARGET_MAX_BYTES = 102400;
    private const IMAGE_MAX_DIMENSION = 1280;

    public function index(Request $request)
    {
        $viewer = $request->user();
        $viewerId = $viewer->id;

        $stories = app(\App\Services\StoryAccess::class)->visibleTo(Story::query(), (int)$viewerId)
            ->with(['user:id,name,username,profile_image,avatar_url,is_private_account','views:id,story_id,user_id','likes:id,story_id,user_id,liked_at'])
            ->withCount(['likes','comments'])->orderBy('created_at')->orderBy('id')->get();

        $controls = \Illuminate\Support\Facades\Schema::hasTable('story_user_controls') ? \Illuminate\Support\Facades\DB::table('story_user_controls')->where(function($q)use($viewerId){$q->where('user_id',$viewerId)->orWhere('target_id',$viewerId)->orWhereColumn('user_id','target_id');})->get()->keyBy(fn($row)=>$row->user_id.':'.$row->target_id) : collect();
        $resharing = app(\App\Services\StoryResharing::class);
        $resharingAvailable = $resharing->available();
        $grouped = $stories
            ->groupBy('user_id')
            ->map(function ($userStories) use ($viewerId,$controls,$resharing,$resharingAvailable) {
                $sortedStories = $userStories
                    ->sortBy([['created_at','asc'],['id','asc']])
                    ->values();

                $items = $sortedStories->map(function ($story) use ($viewerId,$controls,$resharing,$resharingAvailable) {
                    $seen = $story->views->contains('user_id', $viewerId);
                    $likedByMe = $story->likes->contains('user_id', $viewerId);
                    return [
                        'id' => $story->id,
                        'can_reshare' => $resharingAvailable && $resharing->canShareVisibleStory((int) $viewerId, $story),
                        'resharing_allowed' => $resharingAvailable && (int) $story->user_id === (int) $viewerId ? $story->resharing_allowed : null,
                        'has_reshare_source' => $resharingAvailable && $story->reshare_source !== null,
                        'media_path' => $story->media_path,
                        'media_type' => $story->media_type,
                        'cover_url' => $story->cover_url,
                        'sequence_id' => $story->sequence_id,
                        'sequence_index' => $story->sequence_index,
                        'caption' => $story->caption,
                        'interactions' => $story->interactions,
                        'created_at' => $story->created_at,
                        'expires_at' => $story->expires_at,
                        'seen' => $seen,
                        'replies_allowed' => !($controls->get($story->user_id.':'.$viewerId)->replies_disabled ?? false) && !($controls->get($story->user_id.':'.$story->user_id)->replies_disabled ?? false),
                        'audience' => $story->audience ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'visibility' => $story->visibility ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'privacy' => $story->privacy ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'close_friends_only' => (bool) $story->close_friends_only,
                        'viewers_count' => $story->views->count(),
                        'captions' => $story->captions,
                        'likes_count' => (int) ($story->likes_count ?? $story->likes->count()),
                        'comments_count' => (int) ($story->comments_count ?? 0),
                        'liked_by_me' => $likedByMe,
                    ];
                })->values();

                $first = $sortedStories->first();
                $seenAll = $items->every(fn ($item) => $item['seen'] === true);
                $latestAt = optional($sortedStories->last())->created_at;

                return [
                    'user' => [
                        'id' => $first->user->id,
                        'name' => $first->user->name,
                        'username' => $first->user->username,
                        'profile_image' => $first->user->profile_image ? 'storage/' . ltrim($first->user->profile_image, '/') : null,
                        'avatar_url' => $first->user->avatar_url,
                    ],
                    'muted' => (bool)($controls->get($viewerId.':'.$first->user_id)->muted ?? false),
                    'items' => $items,
                    'seen_all' => $seenAll,
                    'latest_at' => $latestAt,
                ];
            })
            ->sortBy([
                fn ($group) => $group['user']['id'] === $viewerId ? 0 : 1,
                fn ($group) => $group['seen_all'] ? 1 : 0,
                fn ($group) => -strtotime((string) $group['latest_at']),
            ])
            ->values();

        return response()->json($grouped);
    }

    public function store(Request $request)
    {
        // Old clients must upgrade rather than publish unprotected files without receipts.
        return response()->json(['message'=>'Güvenli Story paylaşımı için uygulamayı güncelle.','protocol_version'=>1],426);
    }

    public function viewers(Request $request, Story $story)
    {
        $user = $request->user();
        if ((int) $story->user_id !== (int) $user->id) {
            abort(403, 'Bu story görüntüleyenleri yalnızca sahibi görebilir.');
        }

        $likedMap = StoryLike::query()
            ->where('story_id', $story->id)
            ->get()
            ->keyBy('user_id');

        $viewers = StoryView::query()
            ->with(['user:id,name,username,profile_image,avatar_url'])
            ->where('story_id', $story->id)
            ->latest('viewed_at')
            ->get()
            ->map(function (StoryView $view) use ($likedMap) {
                $viewer = $view->user;

                return [
                    'id' => $view->id,
                    'viewed_at' => $view->viewed_at,
                    'liked' => $likedMap->has($view->user_id),
                    'liked_at' => optional($likedMap->get($view->user_id))->liked_at,
                    'user' => $viewer ? [
                        'id' => $viewer->id,
                        'name' => $viewer->name,
                        'username' => $viewer->username,
                        'profile_image' => $viewer->profile_image ? 'storage/' . ltrim($viewer->profile_image, '/') : null,
                        'avatar_url' => $viewer->avatar_url,
                    ] : null,
                ];
            })
            ->values();

        return response()->json([
            'story_id' => $story->id,
            'count' => $viewers->count(),
            'data' => $viewers,
        ]);
    }

    public function toggleLike(Request $request, Story $story)
    {
        abort_unless($this->canAccessStory((int) $request->user()->id, $story), 403, 'Bu story beğenilemez.');

        $liked=\Illuminate\Support\Facades\DB::transaction(function()use($request,$story){
            $story=Story::whereKey($story->id)->lockForUpdate()->firstOrFail();
            abort_unless($this->canAccessStory((int)$request->user()->id,$story),403);
            $existing=StoryLike::where('story_id',$story->id)->where('user_id',$request->user()->id)->first();
            if($existing){$existing->delete();return false;}
            StoryLike::create(['story_id'=>$story->id,'user_id'=>$request->user()->id,'liked_at'=>now()]);
            app(\App\Services\StoryNotifications::class)->enqueue($story,'like',(int)$request->user()->id,(int)$story->user_id,'like');
            return true;
        },3);
        return response()->json(['liked'=>$liked,'likes_count'=>StoryLike::where('story_id',$story->id)->count()]);
    }

    public function seen(Request $request, Story $story)
    {
        abort_unless($this->canAccessStory((int)$request->user()->id,$story),403);
        if ($story->expires_at && $story->expires_at->isPast()) {
            return response()->json(['message' => 'Story süresi dolmuş.'], 410);
        }

        StoryView::query()->updateOrCreate(
            [
                'story_id' => $story->id,
                'user_id' => $request->user()->id,
            ],
            [
                'viewed_at' => now(),
            ]
        );

        return response()->json(['status' => 'ok']);
    }

    public function audience(Request $request, Story $story)
    {
        abort_unless((int)$story->user_id === (int)$request->user()->id, 403);
        abort_unless(app(\App\Services\StoryAccess::class)->canView((int)$request->user()->id,$story),410);
        $data=$request->validate(['audience'=>'required|in:public,close_friends']);
        $story->update(['audience'=>$data['audience'],'visibility'=>$data['audience'],'privacy'=>$data['audience'],'close_friends_only'=>$data['audience']==='close_friends']);
        return response()->json(['story_id'=>$story->id,'audience'=>$story->audience,'expires_at'=>$story->expires_at]);
    }

    public function destroy(Request $request, Story $story)
    {
        if ((int) $story->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $story->delete();

        return response()->json(['status' => 'deleted']);
    }

    private function canAccessStory(int $viewerId, Story $story): bool
    {
        return app(\App\Services\StoryAccess::class)->canView($viewerId,$story);
    }
}
