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
        return response()->json(['reposted_by_me'=>true, 'reposts_count'=>$post->reposts()->count()]);
    }
    public function destroy(Request $request, Post $post) {
        // Undo remains possible after an author makes their account private.
        PostRepost::where('post_id',$post->id)->where('user_id',$request->user()->id)->delete();
        return response()->json(['reposted_by_me'=>false, 'reposts_count'=>$post->reposts()->count()]);
    }
}
