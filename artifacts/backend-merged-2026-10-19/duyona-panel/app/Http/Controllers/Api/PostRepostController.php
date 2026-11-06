<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Post, PostRepost, PostHide};
use App\Services\PostRepostService;
use Illuminate\Http\Request;
class PostRepostController extends Controller {
    public function store(Request $request, Post $post, PostRepostService $service) {
        $viewer = (int) $request->user()->id;
        abort_unless(Post::whereKey($post->id)->repostable()->exists(), 403, 'Bu gönderi yeniden paylaşılamaz.');
        abort_if($service->blockedIds($viewer)->contains($post->user_id), 403);
        abort_if(PostHide::where('user_id', $viewer)->where('post_id', $post->id)->exists(), 404);
        // Unique constraint + createOrFirst makes retries/concurrent requests idempotent.
        PostRepost::query()->firstOrCreate(['post_id'=>$post->id, 'user_id'=>$viewer]);
        return response()->json(['reposted_by_me'=>true, 'reposts_count'=>$post->reposts()->count() + $post->quotes()->count()]);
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
