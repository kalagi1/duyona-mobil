<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User, Post, PostComment, PostRepost, UserFollow, UserBlock};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, DB};
class CommentImageTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
        \Illuminate\Support\Facades\Http::fake();
        \Illuminate\Support\Facades\Storage::fake('public');
        $this->mock(\App\Services\ContentModerationService::class, function ($m) { $m->shouldReceive('moderate')->andReturn(['blocked'=>false]); });
        $this->assertSame('sqlite',config('database.default'));
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        config(['app.key'=>'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users',function(Blueprint $t){
            $t->boolean('is_premium')->default(false); $t->timestamp('premium_until')->nullable();
            $t->string('username')->nullable(); $t->string('role')->default('user');
            $t->string('profile_image')->nullable(); $t->string('avatar_url')->nullable();
            $t->boolean('is_psychologist_approved')->default(false); $t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);$t->softDeletes();
        });
        foreach (['2026_02_22_000001_create_user_follows_table','2026_02_11_000020_create_posts_table','2026_02_11_000021_create_post_media_table','2026_02_11_000022_create_post_likes_table','2026_02_13_000001_create_post_comments_table','2026_03_21_190000_create_user_blocks_table','2026_03_21_193000_create_post_saves_table','2026_03_26_150000_add_settings_to_posts_table','2026_05_23_220000_add_is_anonymous_to_posts_table','2026_06_04_210000_create_post_hides_table','2026_06_17_180000_add_agenda_id_to_posts_table','2026_10_22_120000_create_post_reposts_table','2026_05_16_171500_create_post_comment_likes_table','2026_10_22_150000_add_image_path_to_post_comments_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
    }

    public function test_post_owner_can_delete_comments_and_replies_written_by_other_users(): void
    {
        $owner = User::create(['name' => 'Owner', 'email' => 'owner@example.test', 'password' => 'test-password']);
        $author = User::create(['name' => 'Author', 'email' => 'author@example.test', 'password' => 'test-password']);
        $viewer = User::create(['name' => 'Viewer', 'email' => 'viewer@example.test', 'password' => 'test-password']);
        $post = Post::create(['user_id' => $owner->id, 'caption' => 'Gönderi']);
        $root = PostComment::create(['post_id' => $post->id, 'user_id' => $author->id, 'body' => 'Yorum']);
        $reply = PostComment::create(['post_id' => $post->id, 'user_id' => $author->id, 'parent_id' => $root->id, 'body' => 'Yanıt']);
        $list = "/api/posts/{$post->id}/comments";

        $this->actingAs($viewer, 'sanctum')->getJson($list)->assertOk()
            ->assertJsonPath('0.can_delete', false)->assertJsonPath('0.replies.0.can_delete', false);
        $this->deleteJson("/api/comments/{$root->id}")->assertForbidden();

        $this->actingAs($owner, 'sanctum')->getJson($list)->assertOk()
            ->assertJsonPath('0.can_delete', true)->assertJsonPath('0.replies.0.can_delete', true);
        $this->patchJson("/api/comments/{$root->id}", ['body' => 'Düzenlendi'])->assertForbidden();
        $this->deleteJson("/api/comments/{$reply->id}")->assertOk()->assertJsonPath('deleted_count', 1);
        $this->assertModelMissing($reply);
        $this->assertModelExists($root);
        $this->deleteJson("/api/comments/{$root->id}")->assertOk()->assertJsonPath('deleted_count', 1);
        $this->getJson($list)->assertOk()->assertExactJson([]);
    }

    public function test_images_are_stored_validated_and_returned_for_comments_and_replies(): void {
        $u = User::create(['name'=>'Photo','email'=>'photo@example.test','password'=>'test-password']);
        $this->actingAs($u, 'sanctum');
        $p = Post::create(['user_id'=>$u->id,'caption'=>'Test']);
        $url = "/api/posts/$p->id/comments";
        $photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6N8AAAAASUVORK5CYII=';
        $result = $this->postJson($url, ['image_base64'=>$photo])->assertCreated()->assertJsonPath('body','');
        $path = $result->json('image_path');
        $this->assertNotEmpty($path);
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($path);
        $result->assertJsonPath('image_url','storage/'.$path);
        $reply = $this->postJson($url, ['body'=>'Resimli yanıt','parent_id'=>$result->json('id'),'image_base64'=>$photo])->assertCreated();
        $this->getJson($url)->assertOk()->assertJsonPath('0.image_url','storage/'.$path)->assertJsonPath('0.replies.0.image_url',$reply->json('image_url'));
        $this->postJson($url, [])->assertUnprocessable();
        $this->postJson($url, ['image_base64'=>'invalid'])->assertUnprocessable();
        $this->postJson($url, ['image_base64'=>'data:image/png;base64,'.base64_encode(str_repeat('not an image',20))])->assertUnprocessable();
        $this->postJson($url, ['body'=>'Normal yorum'])->assertCreated()->assertJsonPath('image_url',null);
        $file = tempnam(sys_get_temp_dir(),'comment-test');
        file_put_contents($file,base64_decode(explode(',',$photo,2)[1]));
        try {
            $this->postJson($url, ['image'=>new \Illuminate\Http\UploadedFile($file,'photo.png','image/png',null,true)])->assertCreated();
        } finally { @unlink($file); }
        $p->forceFill(['comments_closed'=>true])->save();
        $this->postJson($url, ['image_base64'=>$photo])->assertUnprocessable();
        $this->assertDatabaseCount('post_comments',4);
        $id = $result->json('id');
        $replyId = $reply->json('id');
        $this->patchJson("/api/comments/$id", ['body'=>'Düzenlendi'])->assertOk()->assertJsonPath('body','Düzenlendi')->assertJsonPath('image_path',$path);
        $this->patchJson("/api/comments/$replyId", ['body'=>'Yanıt düzenlendi'])->assertOk()->assertJsonPath('body','Yanıt düzenlendi');
        $this->patchJson("/api/comments/$id", ['body'=>''])->assertOk()->assertJsonPath('image_path',$path);
        $textId = \App\Models\PostComment::where('body','Normal yorum')->value('id');
        $this->patchJson("/api/comments/$textId", ['body'=>' '])->assertUnprocessable();
        $this->patchJson("/api/comments/$textId", ['body'=>str_repeat('a',2001)])->assertUnprocessable();
        $other = User::create(['name'=>'Other','email'=>'other@example.test','password'=>'test-password']);
        $this->actingAs($other,'sanctum');
        $this->patchJson("/api/comments/$id", ['body'=>'Başkasının yorumu'])->assertForbidden();
        $this->deleteJson("/api/comments/$id")->assertForbidden();
        $this->actingAs($u,'sanctum');
        $this->deleteJson("/api/comments/$id")->assertOk()->assertJsonPath('deleted_count',2);
        $this->assertDatabaseMissing('post_comments',['id'=>$id]);
        $this->assertDatabaseMissing('post_comments',['id'=>$replyId]);
    }
}
