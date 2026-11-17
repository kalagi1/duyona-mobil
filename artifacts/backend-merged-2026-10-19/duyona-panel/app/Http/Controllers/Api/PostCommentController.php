<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Support\Base64Media;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use App\Models\PostComment;
use App\Models\PostCommentLike;
use App\Models\PostCommentReport;
use App\Models\UserNotification;
use App\Services\ContentModerationService;
use App\Services\ExpoPushService;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class PostCommentController extends Controller
{
    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) return;
        try {
            Http::timeout(5)->withBasicAuth(...explode(':', $key, 2))
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => $name,
                    'data' => $data,
                ]);
        } catch (\Throwable $e) {
            Log::warning('Ably publish (comment): ' . $e->getMessage());
        }
    }

    public function index(Request $request, Post $post)
    {
        $viewerId = (int) $request->user()->id;
        abort_unless(Post::whereKey($post->id)->visibleTo($viewerId)->exists(), 404);
        $ownsPost = (int) $post->user_id === $viewerId;
        $comments = PostComment::query()
            ->where('post_id', $post->id)
            ->whereNull('parent_id')
            ->with([
                'user:id,name,username,profile_image,avatar_url',
                'replies.user:id,name,username,profile_image,avatar_url',
                'likes:id,post_comment_id,user_id',
                'replies.likes:id,post_comment_id,user_id',
            ])
            ->withCount(['likes', 'replies'])
            ->orderBy('created_at')
            ->get();

        return response()->json(
            $comments->map(fn (PostComment $comment) => $this->serializeComment($comment, $request, $ownsPost))
        );
    }

    public function store(Request $request, Post $post)
    {
        abort_unless(Post::whereKey($post->id)->visibleTo((int) $request->user()->id)->exists(), 404);
        if ((bool) $post->comments_closed) {
            return response()->json(['message' => 'Bu gönderide yorumlar kapatılmış.'], 422);
        }

        $data = $request->validate([
            'image_base64' => 'nullable|string|max:7340032',
            'image' => 'nullable|image|mimes:jpeg,jpg,png,webp|max:5120',
            'body' => 'nullable|string|max:2000',
            'comment' => 'nullable|string|max:2000',
            'parent_id' => 'nullable|integer|exists:post_comments,id',
        ]);

        $body = trim((string) ($data['body'] ?? $data['comment'] ?? ''));
        if ($body === '' && !$request->hasFile('image') && !$request->filled('image_base64')) {
            return response()->json(['message' => 'Yorum bos olamaz.'], 422);
        }

        $moderation = app(ContentModerationService::class)->moderate($body);
        if ($moderation['blocked']) {
            return response()->json(['message' => $moderation['reason']], 422);
        }

        if (!empty($data['parent_id'])) {
            $parent = PostComment::where('id', $data['parent_id'])->first();
            if (!$parent || $parent->post_id !== $post->id) {
                return response()->json(['message' => 'Geçersiz yanıt.'], 422);
            }
        }

        $image = $request->file('image');
        $temporaryImage = null;
        try {
            if (!$image && $request->filled('image_base64')) {
                $temporaryImage = Base64Media::toUploadedFile($data['image_base64'], 'comment');
                $image = $temporaryImage;
                if (!$image) {
                    throw ValidationException::withMessages(['image_base64' => 'Fotoğraf okunamadı.']);
                }
            }
            Validator::make(['image' => $image], [
                'image' => 'nullable|image|mimes:jpeg,jpg,png,webp|max:5120',
            ])->validate();
            $imagePath = $image ? $image->store('comment-images', 'public') : null;
        } finally {
            if ($temporaryImage) @unlink($temporaryImage->getPathname());
        }

        try {
        $comment = PostComment::create([
            'post_id' => $post->id,
            'user_id' => $request->user()->id,
            'parent_id' => $data['parent_id'] ?? null,
            'body' => $body,
            'image_path' => $imagePath,
        ]);
        } catch (\Throwable $error) {
            if ($imagePath) Storage::disk('public')->delete($imagePath);
            throw $error;
        }
        $notificationBody = $body !== '' ? $body : '📷 Fotoğraf';

        $comment->load([
            'user:id,name,username,profile_image,avatar_url',
            'likes:id,post_comment_id,user_id',
        ])->loadCount(['likes', 'replies']);

        $actorId = (int) $request->user()->id;
        $actorName = (string) ($request->user()?->name ?? 'Bir kullanıcı');

        $actorProfileImage = $request->user()?->profile_image
            ? 'storage/' . ltrim((string) $request->user()->profile_image, '/')
            : null;
        $actorAvatarUrl = $request->user()?->avatar_url;
        $postPreviewImage = $post->media()->orderBy('sort_order')->value('path');

        if ((int) $post->user_id !== $actorId) {
            $postCommentNotificationData = [
                'type' => 'post_comment',
                'post_id' => (int) $post->id,
                'comment_id' => (int) $comment->id,
                'actor_id' => $actorId,
                'actor_name' => $actorName,
                'actor_profile_image' => $actorProfileImage,
                'actor_avatar_url' => $actorAvatarUrl,
                'post_preview_image' => $postPreviewImage,
            ];

            UserNotification::create([
                'user_id' => (int) $post->user_id,
                'title' => $actorName . ' gönderine yorum yaptı',
                'body' => $notificationBody,
                'data' => $postCommentNotificationData,
                'is_read' => false,
            ]);

            app(ExpoPushService::class)->sendPushToUser(
                (int) $post->user_id,
                $actorName . ' gönderine yorum yaptı',
                $notificationBody,
                $postCommentNotificationData
            );
        }

        if (!empty($data['parent_id'])) {
            $parentOwnerId = (int) ($parent?->user_id ?? 0);
            if ($parentOwnerId > 0 && $parentOwnerId !== $actorId && $parentOwnerId !== (int) $post->user_id) {
                $replyNotificationData = [
                    'type' => 'post_comment_reply',
                    'post_id' => (int) $post->id,
                    'comment_id' => (int) $comment->id,
                    'parent_comment_id' => (int) $data['parent_id'],
                    'actor_id' => $actorId,
                    'actor_name' => $actorName,
                    'actor_profile_image' => $actorProfileImage,
                    'actor_avatar_url' => $actorAvatarUrl,
                    'post_preview_image' => $postPreviewImage,
                ];

                UserNotification::create([
                    'user_id' => $parentOwnerId,
                    'title' => $actorName . ' yorumuna yanıt verdi',
                    'body' => $notificationBody,
                    'data' => $replyNotificationData,
                    'is_read' => false,
                ]);

                app(ExpoPushService::class)->sendPushToUser(
                    $parentOwnerId,
                    $actorName . ' yorumuna yanıt verdi',
                    $notificationBody,
                    $replyNotificationData
                );
            }
        }

        $this->publishAbly("posts:{$post->id}:comments", 'comment.created', [
            'id' => $comment->id,
            'post_id' => $post->id,
            'user_id' => $comment->user_id,
        ]);

        $serialized = $this->serializeComment($comment, $request);

        return response()->json(array_merge($serialized, [
            'status' => true,
            'comment' => $serialized,
        ]), 201);
    }

    public function update(Request $request, PostComment $comment)
    {
        if ((int) $comment->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Bu yorumu düzenleme yetkiniz yok.'], 403);
        }
        $data = $request->validate(['body' => 'present|nullable|string|max:2000']);
        $body = trim((string) ($data['body'] ?? ''));
        if ($body === '' && !$comment->image_path) {
            return response()->json(['message' => 'Yorum boş olamaz.'], 422);
        }
        $moderation = app(ContentModerationService::class)->moderate($body);
        if ($moderation['blocked']) {
            return response()->json(['message' => $moderation['reason']], 422);
        }
        $comment->update(['body' => $body]);
        $comment->load('user', 'likes')->loadCount(['likes', 'replies']);
        $this->publishAbly("posts:{$comment->post_id}:comments", 'comment.updated', [
            'id' => $comment->id, 'post_id' => $comment->post_id,
        ]);
        return response()->json($this->serializeComment($comment, $request));
    }

    public function destroy(Request $request, PostComment $comment)
    {
        $viewerId = (int) $request->user()->id;
        if ((int) $comment->user_id !== $viewerId &&
            !Post::whereKey($comment->post_id)->where('user_id', $viewerId)->exists()) {
            return response()->json(['message' => 'Bu yorumu silme yetkiniz yok.'], 403);
        }

        $comment->load('replies.replies');
        $deletedCount = $this->countCommentTree($comment);
        $commentId = (int) $comment->id;
        $imagePaths = $this->commentImagePaths($comment);
        $comment->delete();
        if ($imagePaths) Storage::disk('public')->delete($imagePaths);

        $this->publishAbly("posts:{$comment->post_id}:comments", 'comment.deleted', [
            'id' => $commentId,
            'post_id' => (int) $comment->post_id,
        ]);

        return response()->json([
            'status' => 'deleted',
            'comment_id' => $commentId,
            'deleted_count' => $deletedCount,
        ]);
    }

    public function toggleLike(Request $request, PostComment $comment)
    {
        abort_unless(Post::whereKey($comment->post_id)->visibleTo((int) $request->user()->id)->exists(), 404);
        $userId = (int) $request->user()->id;
        $existing = PostCommentLike::query()
            ->where('post_comment_id', $comment->id)
            ->where('user_id', $userId)
            ->first();

        if ($existing) {
            $existing->delete();
            $liked = false;
        } else {
            PostCommentLike::query()->create([
                'post_comment_id' => $comment->id,
                'user_id' => $userId,
            ]);
            $liked = true;
        }

        return response()->json([
            'comment_id' => (int) $comment->id,
            'liked' => $liked,
            'likes_count' => PostCommentLike::query()->where('post_comment_id', $comment->id)->count(),
        ]);
    }

    public function report(Request $request, PostComment $comment)
    {
        abort_unless(Post::whereKey($comment->post_id)->visibleTo((int) $request->user()->id)->exists(), 404);
        if ((int) $comment->user_id === (int) $request->user()->id) {
            return response()->json(['message' => 'Kendi yorumunuzu şikayet edemezsiniz.'], 422);
        }

        $data = $request->validate([
            'reason' => 'required|string|max:2000',
        ]);

        PostCommentReport::query()->create([
            'post_comment_id' => $comment->id,
            'user_id' => $request->user()->id,
            'reason' => $data['reason'],
        ]);

        return response()->json([
            'status' => 'ok',
            'comment_id' => (int) $comment->id,
        ]);
    }

    private function serializeComment(PostComment $comment, Request $request, bool $ownsPost = false): array
    {
        $replyItems = $this->serializeFlatReplies($comment, $request, $ownsPost);
        $replyCount = max(
            (int) ($comment->replies_count ?? 0),
            max(0, $this->countCommentTree($comment) - 1),
            count($replyItems)
        );

        return [
            'id' => (int) $comment->id,
            'post_id' => (int) $comment->post_id,
            'user_id' => (int) $comment->user_id,
            'can_delete' => $ownsPost || (int) $comment->user_id === (int) $request->user()->id,
            'parent_id' => $comment->parent_id ? (int) $comment->parent_id : null,
            'body' => (string) $comment->body,
            'comment' => (string) $comment->body,
            'image_path' => $comment->image_path,
            'image_url' => $comment->image_path ? 'storage/' . ltrim($comment->image_path, '/') : null,
            'created_at' => optional($comment->created_at)?->toISOString(),
            'updated_at' => optional($comment->updated_at)?->toISOString(),
            'likes_count' => (int) ($comment->likes_count ?? ($comment->relationLoaded('likes') ? $comment->likes->count() : $comment->likes()->count())),
            'like_count' => (int) ($comment->likes_count ?? ($comment->relationLoaded('likes') ? $comment->likes->count() : $comment->likes()->count())),
            'replies_count' => $replyCount,
            'liked' => $this->isLikedByUser($comment, $request),
            'is_liked_by_me' => $this->isLikedByUser($comment, $request),
            'user' => [
                'id' => (int) $comment->user?->id,
                'name' => (string) ($comment->user?->name ?? 'Kullanıcı'),
                'username' => (string) ($comment->user?->username ?? ''),
                'profile_image' => $comment->user?->profile_image,
                'avatar_url' => $comment->user?->avatar_url,
            ],
            'replies' => $replyItems,
            'childs' => $replyItems,
        ];
    }

    private function commentImagePaths(PostComment $comment): array
    {
        $paths = $comment->image_path ? [$comment->image_path] : [];
        foreach ($comment->replies as $reply) {
            $paths = array_merge($paths, $this->commentImagePaths($reply));
        }
        return $paths;
    }

    private function serializeFlatReplies(PostComment $comment, Request $request, bool $ownsPost): array
    {
        $comment->loadMissing([
            'replies.user:id,name,username,profile_image,avatar_url',
            'replies.likes:id,post_comment_id,user_id',
            'replies',
        ]);

        $items = [];

        foreach (($comment->replies ?? new EloquentCollection()) as $reply) {
            $reply->loadMissing([
                'user:id,name,username,profile_image,avatar_url',
                'likes:id,post_comment_id,user_id',
                'replies',
            ]);

            $items[] = [
                'id' => (int) $reply->id,
                'post_id' => (int) $reply->post_id,
                'user_id' => (int) $reply->user_id,
                'can_delete' => $ownsPost || (int) $reply->user_id === (int) $request->user()->id,
                'parent_id' => $comment->id,
                'body' => (string) $reply->body,
                'comment' => (string) $reply->body,
                'image_path' => $reply->image_path,
                'image_url' => $reply->image_path ? 'storage/' . ltrim($reply->image_path, '/') : null,
                'created_at' => optional($reply->created_at)?->toISOString(),
                'updated_at' => optional($reply->updated_at)?->toISOString(),
                'likes_count' => (int) ($reply->likes_count ?? ($reply->relationLoaded('likes') ? $reply->likes->count() : $reply->likes()->count())),
                'like_count' => (int) ($reply->likes_count ?? ($reply->relationLoaded('likes') ? $reply->likes->count() : $reply->likes()->count())),
                'replies_count' => 0,
                'liked' => $this->isLikedByUser($reply, $request),
                'is_liked_by_me' => $this->isLikedByUser($reply, $request),
                'user' => [
                    'id' => (int) $reply->user?->id,
                    'name' => (string) ($reply->user?->name ?? 'Kullanıcı'),
                    'username' => (string) ($reply->user?->username ?? ''),
                    'profile_image' => $reply->user?->profile_image,
                    'avatar_url' => $reply->user?->avatar_url,
                ],
                'replies' => [],
                'childs' => [],
            ];

            foreach ($this->serializeFlatReplies($reply, $request, $ownsPost) as $nestedReply) {
                $nestedReply['parent_id'] = (int) $comment->id;
                $items[] = $nestedReply;
            }
        }

        usort($items, fn (array $a, array $b) => strtotime((string) ($a['created_at'] ?? '')) <=> strtotime((string) ($b['created_at'] ?? '')));

        return array_values($items);
    }

    private function isLikedByUser(PostComment $comment, Request $request): bool
    {
        $userId = (int) ($request->user()?->id ?? 0);
        if ($userId <= 0) {
            return false;
        }

        if ($comment->relationLoaded('likes')) {
            return $comment->likes->contains('user_id', $userId);
        }

        return $comment->likes()->where('user_id', $userId)->exists();
    }

    private function countCommentTree(PostComment $comment): int
    {
        $replies = $comment->relationLoaded('replies') ? $comment->replies : $comment->replies()->get();
        $count = 1;

        foreach ($replies as $reply) {
            $reply->loadMissing('replies');
            $count += $this->countCommentTree($reply);
        }

        return $count;
    }
}
