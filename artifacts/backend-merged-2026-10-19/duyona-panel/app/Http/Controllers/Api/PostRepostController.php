<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Post, PostRepost, PostHide, User};
use App\Services\{ExpoPushService, NotificationRealtime, PostRepostService};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class PostRepostController extends Controller {
    public function store(Request $request, Post $post, PostRepostService $service) {
        $actor = $request->user();
        $viewer = (int) $actor->id;
        abort_unless(Post::whereKey($post->id)->repostable()->exists(), 403, 'Bu gönderi yeniden paylaşılamaz.');
        abort_if($service->blockedIds($viewer)->contains($post->user_id), 403);
        abort_if(PostHide::where('user_id', $viewer)->where('post_id', $post->id)->exists(), 404);
        DB::transaction(function () use ($post, $actor, $viewer) {
            $repost = PostRepost::query()->createOrFirst(['post_id' => $post->id, 'user_id' => $viewer]);
            if ($repost->wasRecentlyCreated && (int) $post->user_id !== $viewer) {
                $this->notifyPostAuthor($post, $actor, $repost);
            }
        });
        return response()->json(['reposted_by_me'=>true, 'reposts_count'=>$post->reposts()->count() + $post->quotes()->count()]);
    }

    private function notifyPostAuthor(Post $post, User $actor, PostRepost $repost): void
    {
        $recipient = (int) $post->user_id;
        $actorName = $actor->name ?: 'Bir kullanıcı';
        $title = $actorName . ' gönderini yeniden paylaştı';
        $data = [
            'type' => 'post_repost',
            'post_id' => (int) $post->id,
            'actor_id' => (int) $actor->id,
            'actor_name' => $actorName,
            'actor_profile_image' => $actor->profile_image,
            'actor_avatar_url' => $actor->avatar_url,
        ];

        $push = app(ExpoPushService::class);
        $push->createNotification($recipient, $title, '', $data, push: false);

        DB::afterCommit(function () use ($push, $recipient, $title, $data, $repost) {
            try {
                app(NotificationRealtime::class)->changed($recipient);
            } catch (\Throwable $error) {
                report($error);
            }

            try {
                $push->sendPushToUser($recipient, $title, '', $data, options: [
                    'category' => 'social',
                    'dedupe_key' => 'post_repost:' . $repost->id,
                ]);
            } catch (\Throwable $error) {
                report($error);
            }
        });
    }

    public function quote(Request $request, Post $post, PostRepostService $service) {
        $data = $request->validate(['caption' => 'required|string|max:2000']);
        $caption = trim($data['caption']);
        abort_if($caption === '', 422, 'Alıntına bir metin ekle.');
        $viewer = (int) $request->user()->id;
        abort_unless(Post::whereKey($post->id)->repostable()->exists(), 403, 'Bu gönderi alıntılanamaz.');
        abort_if($service->blockedIds($viewer)->contains($post->user_id), 403);
        abort_if(PostHide::where('user_id', $viewer)->where('post_id', $post->id)->exists(), 404);
        $quote = Post::create([
            'user_id' => $viewer, 'caption' => $caption, 'quoted_post_id' => $post->id,
            'tags' => [], 'is_anonymous' => false, 'is_archived' => false,
        ]);
        $quote->load('user', 'media');
        return response()->json(array_merge($quote->toArray(), $service->metadata($quote)), 201);
    }
    public function destroy(Request $request, Post $post) {
        // Undo remains possible after an author makes their account private.
        PostRepost::where('post_id',$post->id)->where('user_id',$request->user()->id)->delete();
        return response()->json(['reposted_by_me'=>false, 'reposts_count'=>$post->reposts()->count() + $post->quotes()->count()]);
    }
}
