<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DirectConversation;
use App\Models\DirectConversationParticipant;
use App\Models\DirectMessage;
use App\Models\Post;
use App\Models\PostComment;
use App\Models\PostLike;
use App\Models\PostReport;
use App\Models\User;
use App\Models\UserReport;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

class AdminReportController extends Controller
{
    public function storyReports(Request $request) {
        $this->ensureAdmin($request);
        return response()->json(\App\Models\StoryReport::query()->orderByDesc('id')->paginate(30));
    }
    public function storyReportMedia(Request $request, \App\Models\StoryReport $storyReport, StoryPublishingController $publishing)
    {
        $this->ensureAdmin($request);
        abort_if(in_array($storyReport->status, ['accepted', 'rejected'], true), 404);
        return $publishing->mediaResponse(\App\Models\Story::findOrFail($storyReport->story_id), 'media');
    }

    public function resolveStoryReport(Request $request, \App\Models\StoryReport $storyReport) {
        $this->ensureAdmin($request);
        $data=$request->validate(['action'=>'required|in:review,reject,remove','note'=>'required|string|max:1000']);
        return \Illuminate\Support\Facades\DB::transaction(function()use($request,$storyReport,$data){
            $report=\App\Models\StoryReport::whereKey($storyReport->id)->lockForUpdate()->firstOrFail();
            if(in_array($report->status,['accepted','rejected']))abort(409,'Bu şikâyet sonuçlandırıldı.');
            $history=json_decode($report->action_history?:'[]',true);
            $history[]=['action'=>$data['action'],'note'=>$data['note'],'actor_id'=>$request->user()->id,'at'=>now()->toISOString()];
            if ($data['action'] === 'remove') {
                $story = \App\Models\Story::findOrFail($report->story_id);
                User::withTrashed()->whereKey($story->user_id)->lockForUpdate()->firstOrFail();
                $matches = \App\Models\Story::where('user_id', $story->user_id)->where(function ($query) use ($story) {
                    $query->whereKey($story->id);
                    if ($story->media_storage_path) {
                        $query->orWhere(fn ($copy) => $copy->where('media_disk', $story->media_disk)
                            ->where('media_storage_path', $story->media_storage_path));
                    }
                    $rawPath = $story->getRawOriginal('media_path');
                    if (is_string($rawPath) && preg_match('#^/?(?:storage/)?stories/#', $rawPath)) {
                        $query->orWhere('media_path', $rawPath);
                    }
                });
                $matches->update(['moderated_at' => now()]);
            }
            $report->forceFill(['status'=>match($data['action']){'review'=>'reviewing','reject'=>'rejected','remove'=>'accepted'},'resolved_by'=>$request->user()->id,'resolved_at'=>$data['action']==='review'?null:now(),'action_history'=>json_encode($history)])->save();
            return response()->json(['id'=>$report->id,'status'=>$report->status]);
        },3);
    }

    public function userReports(Request $request)
    {
        $this->ensureAdmin($request);

        $reports = UserReport::query()
            ->with([
                'reporter:id,name,username,profile_image,avatar_url',
                'reportedUser:id,name,username,profile_image,avatar_url,is_banned,banned_at',
            ])
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (UserReport $report) => $this->serializeUserReportListItem($report));

        return response()->json($reports->values());
    }

    public function userReportDetail(Request $request, UserReport $userReport)
    {
        $this->ensureAdmin($request);

        $userReport->load([
            'reporter:id,name,username,profile_image,avatar_url',
            'reportedUser:id,name,username,profile_image,avatar_url,is_banned,banned_at,ban_reason',
            'resolver:id,name,username',
        ]);

        $reporterId = (int) $userReport->reporter_id;
        $reportedId = (int) $userReport->reported_user_id;

        $conversationIds = DirectConversationParticipant::query()
            ->from('direct_conversation_participants as p1')
            ->join('direct_conversation_participants as p2', 'p1.conversation_id', '=', 'p2.conversation_id')
            ->where('p1.user_id', $reporterId)
            ->where('p2.user_id', $reportedId)
            ->pluck('p1.conversation_id')
            ->unique()
            ->values();

        $messages = DirectMessage::query()
            ->with(['user:id,name,username,profile_image,avatar_url'])
            ->whereIn('conversation_id', $conversationIds)
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->sortBy('id')
            ->values()
            ->map(function (DirectMessage $message) {
                return [
                    'id' => $message->id,
                    'conversation_id' => $message->conversation_id,
                    'message' => $message->message,
                    'attachment_type' => $message->attachment_type,
                    'attachment_name' => $message->attachment_name,
                    'attachment_url' => $message->attachment_url,
                    'created_at' => $message->created_at,
                    'user' => [
                        'id' => $message->user?->id,
                        'name' => $message->user?->name,
                        'username' => $message->user?->username,
                    ],
                ];
            });

        $comments = PostComment::query()
            ->with([
                'user:id,name,username,profile_image,avatar_url',
                'post:id,user_id,caption,title',
                'post.user:id,name,username',
            ])
            ->where(function ($query) use ($reporterId, $reportedId) {
                $query
                    ->where('user_id', $reporterId)
                    ->whereHas('post', fn ($postQuery) => $postQuery->where('user_id', $reportedId))
                    ->orWhere(function ($nested) use ($reporterId, $reportedId) {
                        $nested
                            ->where('user_id', $reportedId)
                            ->whereHas('post', fn ($postQuery) => $postQuery->where('user_id', $reporterId));
                    });
            })
            ->latest()
            ->limit(100)
            ->get()
            ->map(function (PostComment $comment) {
                return [
                    'id' => $comment->id,
                    'body' => $comment->body,
                    'created_at' => $comment->created_at,
                    'user' => [
                        'id' => $comment->user?->id,
                        'name' => $comment->user?->name,
                        'username' => $comment->user?->username,
                    ],
                    'post' => [
                        'id' => $comment->post?->id,
                        'title' => $comment->post?->title,
                        'caption' => $comment->post?->caption,
                        'owner' => $comment->post?->user?->name,
                    ],
                ];
            });

        $likes = PostLike::query()
            ->join('posts', 'posts.id', '=', 'post_likes.post_id')
            ->join('users as liker', 'liker.id', '=', 'post_likes.user_id')
            ->join('users as owner', 'owner.id', '=', 'posts.user_id')
            ->where(function ($query) use ($reporterId, $reportedId) {
                $query
                    ->where('post_likes.user_id', $reporterId)
                    ->where('posts.user_id', $reportedId)
                    ->orWhere(function ($nested) use ($reporterId, $reportedId) {
                        $nested
                            ->where('post_likes.user_id', $reportedId)
                            ->where('posts.user_id', $reporterId);
                    });
            })
            ->orderByDesc('post_likes.id')
            ->limit(100)
            ->get([
                'post_likes.id',
                'post_likes.created_at',
                'posts.id as post_id',
                'posts.title as post_title',
                'posts.caption as post_caption',
                'liker.id as liker_id',
                'liker.name as liker_name',
                'liker.username as liker_username',
                'owner.id as owner_id',
                'owner.name as owner_name',
                'owner.username as owner_username',
            ])
            ->map(fn ($like) => [
                'id' => $like->id,
                'created_at' => $like->created_at,
                'post' => [
                    'id' => $like->post_id,
                    'title' => $like->post_title,
                    'caption' => $like->post_caption,
                ],
                'liker' => [
                    'id' => $like->liker_id,
                    'name' => $like->liker_name,
                    'username' => $like->liker_username,
                ],
                'owner' => [
                    'id' => $like->owner_id,
                    'name' => $like->owner_name,
                    'username' => $like->owner_username,
                ],
            ]);

        return response()->json([
            'report' => $this->serializeUserReportListItem($userReport, true),
            'messages' => $messages,
            'comments' => $comments,
            'likes' => $likes,
        ]);
    }

    public function acceptUserReport(Request $request, UserReport $userReport)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'note' => 'nullable|string|max:2000',
        ]);

        if ($userReport->status !== 'open') {
            return response()->json(['message' => 'Bu şikayet zaten kapatılmış.'], 422);
        }

        $reportedUser = $userReport->reportedUser;
        if (!$reportedUser) {
            return response()->json(['message' => 'Şikayet edilen kullanıcı bulunamadı.'], 404);
        }

        $reportedUser->update([
            'is_banned' => true,
            'ban_reason' => $data['note'] ?? $userReport->reason,
            'banned_at' => Carbon::now(),
            'banned_by' => $request->user()->id,
            'is_suspended' => false,
            'suspend_reason' => null,
            'suspended_at' => null,
            'suspended_until' => null,
            'suspended_by' => null,
        ]);
        $reportedUser->tokens()->delete();

        $userReport->update([
            'status' => 'accepted',
            'resolved_at' => Carbon::now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $data['note'] ?? null,
        ]);

        return response()->json([
            'status' => 'accepted',
            'reported_user_banned' => true,
        ]);
    }

    public function rejectUserReport(Request $request, UserReport $userReport)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'note' => 'nullable|string|max:2000',
        ]);

        if ($userReport->status !== 'open') {
            return response()->json(['message' => 'Bu şikayet zaten kapatılmış.'], 422);
        }

        $userReport->update([
            'status' => 'rejected',
            'resolved_at' => Carbon::now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $data['note'] ?? null,
        ]);

        return response()->json(['status' => 'rejected']);
    }

    public function postReports(Request $request)
    {
        $this->ensureAdmin($request);

        $reports = PostReport::query()
            ->with([
                'reporter:id,name,username,profile_image,avatar_url',
                'post:id,user_id,caption,title,music_path,music_duration_seconds,created_at',
                'post.user:id,name,username,profile_image,avatar_url,is_banned,banned_at',
                'post.media:id,post_id,path,sort_order',
            ])
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (PostReport $report) => $this->serializePostReportListItem($report));

        return response()->json($reports->values());
    }

    public function postReportDetail(Request $request, PostReport $postReport)
    {
        $this->ensureAdmin($request);

        $postReport->load([
            'reporter:id,name,username,profile_image,avatar_url',
            'post:id,user_id,caption,title,music_path,music_duration_seconds,created_at',
            'post.user:id,name,username,profile_image,avatar_url,is_banned,banned_at,ban_reason',
            'post.media:id,post_id,path,sort_order',
            'resolver:id,name,username',
        ]);

        return response()->json([
            'report' => $this->serializePostReportListItem($postReport, true),
            'post' => $this->serializePostDetail($postReport->post),
        ]);
    }

    public function acceptPostReport(Request $request, PostReport $postReport)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'note' => 'nullable|string|max:2000',
        ]);

        if ($postReport->status !== 'open') {
            return response()->json(['message' => 'Bu şikayet zaten kapatılmış.'], 422);
        }

        $post = $postReport->post;
        $postOwner = $post?->user;
        if (!$postOwner) {
            return response()->json(['message' => 'Şikayet edilen gönderinin sahibi bulunamadı.'], 404);
        }

        $postOwner->update([
            'is_banned' => true,
            'ban_reason' => $data['note'] ?? $postReport->reason,
            'banned_at' => Carbon::now(),
            'banned_by' => $request->user()->id,
            'is_suspended' => false,
            'suspend_reason' => null,
            'suspended_at' => null,
            'suspended_until' => null,
            'suspended_by' => null,
        ]);
        $postOwner->tokens()->delete();

        $postReport->update([
            'status' => 'accepted',
            'resolved_at' => Carbon::now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $data['note'] ?? null,
        ]);

        return response()->json([
            'status' => 'accepted',
            'reported_user_banned' => true,
        ]);
    }

    public function rejectPostReport(Request $request, PostReport $postReport)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'note' => 'nullable|string|max:2000',
        ]);

        if ($postReport->status !== 'open') {
            return response()->json(['message' => 'Bu şikayet zaten kapatılmış.'], 422);
        }

        $postReport->update([
            'status' => 'rejected',
            'resolved_at' => Carbon::now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $data['note'] ?? null,
        ]);

        return response()->json(['status' => 'rejected']);
    }

    private function serializeUserReportListItem(UserReport $report, bool $includeResolution = false): array
    {
        return [
            'id' => $report->id,
            'reason' => $report->reason,
            'source' => $report->source,
            'context_room_id' => $report->context_room_id,
            'context_match_id' => $report->context_match_id,
            'status' => $report->status,
            'created_at' => $report->created_at,
            'resolved_at' => $report->resolved_at,
            'resolution_note' => $includeResolution ? $report->resolution_note : null,
            'reporter' => [
                'id' => $report->reporter?->id,
                'name' => $report->reporter?->name,
                'username' => $report->reporter?->username,
                'profile_image' => $this->normalizeStoragePath($report->reporter?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($report->reporter?->avatar_url),
            ],
            'reported_user' => [
                'id' => $report->reportedUser?->id,
                'name' => $report->reportedUser?->name,
                'username' => $report->reportedUser?->username,
                'is_banned' => (bool) ($report->reportedUser?->is_banned),
                'profile_image' => $this->normalizeStoragePath($report->reportedUser?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($report->reportedUser?->avatar_url),
            ],
            'resolver' => $includeResolution ? [
                'id' => $report->resolver?->id,
                'name' => $report->resolver?->name,
                'username' => $report->resolver?->username,
            ] : null,
        ];
    }

    private function serializePostReportListItem(PostReport $report, bool $includeResolution = false): array
    {
        return [
            'id' => $report->id,
            'reason' => $report->reason,
            'status' => $report->status,
            'created_at' => $report->created_at,
            'resolved_at' => $report->resolved_at,
            'resolution_note' => $includeResolution ? $report->resolution_note : null,
            'reporter' => [
                'id' => $report->reporter?->id,
                'name' => $report->reporter?->name,
                'username' => $report->reporter?->username,
                'profile_image' => $this->normalizeStoragePath($report->reporter?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($report->reporter?->avatar_url),
            ],
            'post' => [
                'id' => $report->post?->id,
                'title' => $report->post?->title,
                'caption' => $report->post?->caption,
                'has_images' => ($report->post?->media?->count() ?? 0) > 0,
                'has_music' => !empty($report->post?->music_path),
            ],
            'reported_user' => [
                'id' => $report->post?->user?->id,
                'name' => $report->post?->user?->name,
                'username' => $report->post?->user?->username,
                'is_banned' => (bool) ($report->post?->user?->is_banned),
                'profile_image' => $this->normalizeStoragePath($report->post?->user?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($report->post?->user?->avatar_url),
            ],
            'resolver' => $includeResolution ? [
                'id' => $report->resolver?->id,
                'name' => $report->resolver?->name,
                'username' => $report->resolver?->username,
            ] : null,
        ];
    }

    private function serializePostDetail(?Post $post): ?array
    {
        if (!$post) {
            return null;
        }

        $post->loadMissing(['user:id,name,username,profile_image,avatar_url,is_banned', 'media:id,post_id,path,sort_order']);

        return [
            'id' => $post->id,
            'title' => $post->title,
            'caption' => $post->caption,
            'music_path' => $this->normalizeStoragePath($post->music_path),
            'music_duration_seconds' => $post->music_duration_seconds,
            'created_at' => $post->created_at,
            'user' => [
                'id' => $post->user?->id,
                'name' => $post->user?->name,
                'username' => $post->user?->username,
                'is_banned' => (bool) ($post->user?->is_banned),
            ],
            'media' => $post->media->map(fn ($media) => [
                'id' => $media->id,
                'path' => $this->normalizeStoragePath($media->path),
                'sort_order' => $media->sort_order,
            ])->values(),
        ];
    }

    private function normalizeStoragePath(?string $value): ?string
    {
        if (!$value) {
            return null;
        }

        return str_starts_with($value, 'storage/') ? $value : 'storage/' . ltrim($value, '/');
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Bu işlem için admin yetkisi gerekiyor.');
        }
    }
}
