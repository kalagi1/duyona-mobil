<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User, Post, PostComment};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, Storage, Http};
class CommentPhotoTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
        $this->assertSame('sqlite',config('database.default'));
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        config(['app.key'=>'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users',function(Blueprint $t){
            $t->string('username')->nullable(); $t->string('role')->default('user');
            $t->string('profile_image')->nullable(); $t->string('avatar_url')->nullable();
            $t->boolean('is_premium')->default(false); $t->timestamp('premium_until')->nullable();
            $t->boolean('is_psychologist_approved')->default(false); $t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);$t->softDeletes();
        });
        foreach (['2026_02_22_000001_create_user_follows_table','2026_02_11_000020_create_posts_table','2026_02_11_000021_create_post_media_table','2026_02_11_000022_create_post_likes_table','2026_02_13_000001_create_post_comments_table','2026_03_21_190000_create_user_blocks_table','2026_03_21_193000_create_post_saves_table','2026_03_26_150000_add_settings_to_posts_table','2026_05_23_220000_add_is_anonymous_to_posts_table','2026_06_04_210000_create_post_hides_table','2026_06_17_180000_add_agenda_id_to_posts_table','2026_10_22_120000_create_post_reposts_table','2026_05_16_171500_create_post_comment_likes_table','2026_02_07_000004_create_user_notifications_table','2026_10_22_150000_add_image_path_to_post_comments_table','2026_03_07_150000_create_direct_messages_tables','2026_04_04_180000_add_attachment_fields_to_direct_messages_table','2026_04_04_190000_add_hidden_at_to_direct_conversation_participants_table','2026_10_29_120000_add_dm_clear_boundary','2026_02_07_000003_create_user_device_tokens_table','2026_03_01_000042_add_presence_to_user_device_tokens_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
        Schema::table('posts', function (Blueprint $table) {
            $table->string('title')->nullable();
            $table->string('music_path')->nullable();
            $table->unsignedInteger('music_duration_seconds')->nullable();
        });
        foreach (['2026_10_12_150000_add_reply_and_delete_to_direct_messages_table', '2026_10_12_160000_add_video_to_posts_table', '2026_11_01_220000_add_quoted_post_id_to_posts', '2026_11_05_180000_add_user_tags_to_posts_table', '2026_11_05_190000_add_reposts_allowed_to_posts_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
        Storage::fake('public');
        Http::fake();
        $this->mock(\App\Services\ContentModerationService::class, fn ($mock) => $mock->shouldReceive('moderate')->andReturn(['blocked'=>false]));
        $this->mock(\App\Services\ExpoPushService::class, fn ($mock) => $mock->shouldReceive('sendPushToUser')->andReturnNull());
    }

    private function photo(): string {
        return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
    }
    private function person(string $name): User { return User::create(['name'=>$name,'email'=>$name.'@example.test','password'=>'test-only-password']); }
    public function test_photo_only_comment_and_reply_survive_reload_and_are_removed_on_delete(): void {
        $author=$this->person('author');$peer=$this->person('peer');
        $post=Post::create(['user_id'=>$author->id,'caption'=>'Post']);
        $this->actingAs($peer,'sanctum');
        $root=$this->postJson("/api/posts/$post->id/comments",['image_base64'=>$this->photo()])->assertCreated()->assertJsonPath('body','')->json();
        $this->assertNotEmpty($root['image_url']);
        $reply=$this->postJson("/api/posts/$post->id/comments",['parent_id'=>$root['id'],'body'=>'Photo reply','image_base64'=>$this->photo()])->assertCreated()->json();
        $this->getJson("/api/posts/$post->id/comments")->assertOk()->assertJsonPath('0.image_url',$root['image_url'])->assertJsonPath('0.replies.0.image_url',$reply['image_url']);
        $paths=PostComment::pluck('image_path')->all();Storage::disk('public')->assertExists($paths);
        $this->deleteJson('/api/comments/'.$root['id'])->assertOk();
        Storage::disk('public')->assertMissing($paths);
        $this->assertDatabaseCount('post_comments',0);
        $this->assertDatabaseHas('user_notifications',['body'=>'📷 Fotoğraf']);
    }
    public function test_invalid_image_empty_comment_and_cross_post_reply_are_rejected(): void {
        $user=$this->person('author');$post=Post::create(['user_id'=>$user->id,'caption'=>'Post']);
        $other=Post::create(['user_id'=>$user->id,'caption'=>'Other']);
        $parent=PostComment::create(['post_id'=>$other->id,'user_id'=>$user->id,'body'=>'Parent']);
        $this->actingAs($user,'sanctum');
        $this->postJson("/api/posts/$post->id/comments",[])->assertUnprocessable();
        $this->postJson("/api/posts/$post->id/comments",['image_base64'=>'data:image/png;base64,'.base64_encode('not an image')])->assertUnprocessable();
        $this->postJson("/api/posts/$post->id/comments",['image_base64'=>$this->photo(),'parent_id'=>$parent->id])->assertUnprocessable();
        $post->update(['comments_closed'=>true]);
        $this->postJson("/api/posts/$post->id/comments",['image_base64'=>$this->photo()])->assertUnprocessable();
        $this->assertCount(0,Storage::disk('public')->allFiles());
    }
    public function test_text_only_comments_still_work_and_upload_limits_are_enforced(): void {
        $user=$this->person('author');$post=Post::create(['user_id'=>$user->id,'caption'=>'Post']);
        $this->postJson("/api/posts/$post->id/comments",['body'=>'hello'])->assertUnauthorized();
        $this->actingAs($user,'sanctum');
        $this->postJson("/api/posts/$post->id/comments",['body'=>'hello'])->assertCreated()->assertJsonPath('body','hello')->assertJsonPath('image_url',null);
        $image=\Illuminate\Http\UploadedFile::fake()->image('large.jpg')->size(5121);
        $this->post("/api/posts/$post->id/comments",['image'=>$image],['Accept'=>'application/json'])->assertUnprocessable();
        $this->postJson("/api/posts/$post->id/comments",['image_base64'=>'data:image/png;base64,'.str_repeat('A',14*1024*1024)])->assertUnprocessable();
        $this->assertDatabaseCount('post_comments',1);
    }
    public function test_photo_message_can_be_sent_and_loaded_by_both_participants(): void {
        $author=$this->person('author');$peer=$this->person('peer');
        $conversation=\App\Models\DirectConversation::create(['created_by'=>$author->id,'is_request'=>false]);
        foreach ([$author,$peer] as $user) \App\Models\DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$user->id]);
        foreach ([[$author,$peer],[$peer,$author]] as [$sender,$recipient]) {
            $sent=$this->actingAs($sender,'sanctum')->postJson("/api/messages/conversations/$conversation->id/messages",['attachment_base64'=>$this->photo()])->assertCreated()->assertJsonPath('attachment_type','image')->json();
            $this->assertNotEmpty($sent['attachment_url']);
            $this->actingAs($recipient,'sanctum')->getJson("/api/messages/conversations/$conversation->id/messages")->assertOk()->assertJsonFragment(['attachment_url'=>$sent['attachment_url']]);
        }
    }
    public function test_cleared_messages_stay_hidden_when_conversation_starts_again_and_read_receipt_is_returned(): void {
        $author=$this->person('clear-author');$peer=$this->person('clear-peer');
        $conversation=\App\Models\DirectConversation::create(['created_by'=>$author->id,'is_request'=>false]);
        foreach ([$author,$peer] as $user) \App\Models\DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$user->id]);
        $this->actingAs($author,'sanctum')->postJson("/api/messages/conversations/$conversation->id/messages",['message'=>'old one'])->assertCreated();
        $this->postJson("/api/messages/conversations/$conversation->id/messages",['message'=>'old two'])->assertCreated();
        $this->deleteJson("/api/messages/conversations/$conversation->id")->assertOk();
        $this->actingAs($peer,'sanctum')->postJson("/api/messages/conversations/$conversation->id/messages",['message'=>'new message'])->assertCreated();
        $this->actingAs($author,'sanctum')->getJson("/api/messages/conversations/$conversation->id/messages")
            ->assertOk()->assertJsonCount(1,'items')->assertJsonPath('items.0.message','new message');
        $this->postJson("/api/messages/conversations/$conversation->id/read")->assertOk();
        $this->actingAs($peer,'sanctum')->getJson("/api/messages/conversations/$conversation->id/messages")
            ->assertOk()->assertJsonPath('peer_last_read_at',fn($value)=>is_string($value) && $value !== '');
    }
    public function test_audio_message_is_stored_as_audio(): void {
        $author=$this->person('audio-author');$peer=$this->person('audio-peer');
        $conversation=\App\Models\DirectConversation::create(['created_by'=>$author->id,'is_request'=>false]);
        foreach ([$author,$peer] as $user) \App\Models\DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$user->id]);
        $audio=\Illuminate\Http\UploadedFile::fake()->create('voice.m4a',32,'audio/mp4');
        $this->actingAs($author,'sanctum')->post("/api/messages/conversations/$conversation->id/messages",['attachment'=>$audio],['Accept'=>'application/json'])
            ->assertCreated()->assertJsonPath('attachment_type','audio');
    }
    public function test_video_post_is_accepted_and_returned_as_media(): void {
        $author=$this->person('video-author');
        $video=\Illuminate\Http\UploadedFile::fake()->create('clip.mp4',1024,'video/mp4');
        $response=$this->actingAs($author,'sanctum')->post('/api/posts',['video'=>$video,'video_duration_seconds'=>12],['Accept'=>'application/json'])
            ->assertCreated()->assertJsonCount(1,'media');
        $path=$response->json('media.0.path');
        $this->assertStringEndsWith('.mp4',$path);
        Storage::disk('public')->assertExists(preg_replace('#^storage/#','',$path));
    }
    public function test_profile_posts_return_real_save_count(): void {
        $author=$this->person('saved-author');$viewer=$this->person('saved-viewer');
        $post=Post::create(['user_id'=>$author->id,'caption'=>'Saved post']);
        \App\Models\PostSave::create(['user_id'=>$viewer->id,'post_id'=>$post->id]);
        $this->actingAs($viewer,'sanctum')->getJson("/api/users/$author->id/posts")
            ->assertOk()->assertJsonPath('items.0.id',$post->id)
            ->assertJsonPath('items.0.saves_count',1)
            ->assertJsonPath('items.0.saved_by_me',true);
    }
}
