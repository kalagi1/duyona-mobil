<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User, Post, PostRepost, UserFollow, UserBlock};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, DB};
class RepostTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
        $this->assertSame('sqlite',config('database.default'));
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        config(['app.key'=>'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users',function(Blueprint $t){
            $t->string('username')->nullable(); $t->string('role')->default('user');
            $t->string('profile_image')->nullable(); $t->string('avatar_url')->nullable();
            $t->boolean('is_psychologist_approved')->default(false); $t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);$t->softDeletes();
        });
        foreach (['2026_02_22_000001_create_user_follows_table','2026_02_11_000020_create_posts_table','2026_02_11_000021_create_post_media_table','2026_02_11_000022_create_post_likes_table','2026_02_13_000001_create_post_comments_table','2026_03_21_190000_create_user_blocks_table','2026_03_21_193000_create_post_saves_table','2026_03_26_150000_add_settings_to_posts_table','2026_05_23_220000_add_is_anonymous_to_posts_table','2026_06_04_210000_create_post_hides_table','2026_06_17_180000_add_agenda_id_to_posts_table','2026_10_22_120000_create_post_reposts_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
    }
    private function person(string $name): User { return User::create(['name'=>$name,'email'=>$name.'@example.test','password'=>'test-only-password']); }
    private function makePost(User $author): Post {return Post::create(['user_id'=>$author->id,'caption'=>'Original content']);}
    public function test_repost_is_idempotent_and_undo_is_owned(): void {
        $author=$this->person('author');$a=$this->person('a');$b=$this->person('b');$p=$this->makePost($author);
        $this->actingAs($a,'sanctum')->putJson("/api/posts/$p->id/repost")->assertOk()->assertJsonPath('reposts_count',1);
        $this->putJson("/api/posts/$p->id/repost")->assertOk()->assertJsonPath('reposts_count',1);
        $this->actingAs($b,'sanctum')->deleteJson("/api/posts/$p->id/repost")->assertOk()->assertJsonPath('reposts_count',1);
        $this->actingAs($a,'sanctum')->deleteJson("/api/posts/$p->id/repost")->assertOk()->assertJsonPath('reposts_count',0);
        $this->assertDatabaseCount('posts',1);
    }
    public function test_followers_feed_and_profile_use_original_post(): void {
        $author=$this->person('author');$sharer=$this->person('sharer');$viewer=$this->person('viewer');$p=$this->makePost($author);
        UserFollow::create(['follower_id'=>$viewer->id,'followed_id'=>$sharer->id,'status'=>'accepted']);
        $this->actingAs($sharer,'sanctum')->putJson("/api/posts/$p->id/repost")->assertOk();
        $this->actingAs($viewer,'sanctum')->getJson('/api/posts?feed_scope=for_you&per_page=10')->assertOk()->assertJsonPath('items.0.id',$p->id)->assertJsonPath('items.0.user.id',$author->id)->assertJsonPath('items.0.reposted_by.id',$sharer->id)->assertJsonPath('meta.total',1);
        $this->getJson("/api/users/$sharer->id/posts")->assertOk()->assertJsonPath('items.0.id',$p->id);
        $this->getJson("/api/posts/$p->id")->assertOk()->assertJsonPath('reposts_count',1);
        $author->update(['is_private_account'=>true]);
        $this->getJson('/api/posts?feed_scope=for_you')->assertOk()->assertJsonCount(0,'items');
        $this->getJson("/api/users/$sharer->id/posts")->assertOk()->assertJsonCount(0,'items');
    }
    public function test_private_anonymous_archived_and_blocked_posts_cannot_be_reposted(): void {
        $author=$this->person('author');$viewer=$this->person('viewer');$p=$this->makePost($author);$this->actingAs($viewer,'sanctum');
        $author->update(['is_private_account'=>true]);$this->putJson("/api/posts/$p->id/repost")->assertForbidden();
        $author->update(['is_private_account'=>false]);
        foreach (['is_anonymous','is_archived'] as $field){$p->update([$field=>true]);$this->putJson("/api/posts/$p->id/repost")->assertForbidden();$p->update([$field=>false]);}
        UserBlock::create(['blocker_id'=>$author->id,'blocked_user_id'=>$viewer->id]);$this->putJson("/api/posts/$p->id/repost")->assertForbidden();
        $this->assertDatabaseCount('post_reposts',0);
    }
    public function test_undo_remains_available_after_privacy_change(): void {
        $author=$this->person('author');$viewer=$this->person('viewer');$p=$this->makePost($author);
        $this->actingAs($viewer,'sanctum')->putJson("/api/posts/$p->id/repost")->assertOk();
        $author->update(['is_private_account'=>true]);
        $this->deleteJson("/api/posts/$p->id/repost")->assertOk()->assertJsonPath('reposted_by_me',false);
    }
    public function test_authentication_required(): void {
        $p=$this->makePost($this->person('author'));
        $this->putJson("/api/posts/$p->id/repost")->assertUnauthorized();
    }
    public function test_blocked_reposter_and_hidden_original_do_not_enter_feed(): void {
        $author=$this->person('author');$sharer=$this->person('sharer');$viewer=$this->person('viewer');$p=$this->makePost($author);
        UserFollow::create(['follower_id'=>$viewer->id,'followed_id'=>$sharer->id,'status'=>'accepted']);
        PostRepost::create(['post_id'=>$p->id,'user_id'=>$sharer->id]);
        $this->actingAs($viewer,'sanctum');
        UserBlock::create(['blocker_id'=>$sharer->id,'blocked_user_id'=>$viewer->id]);
        $this->getJson('/api/posts?feed_scope=for_you')->assertOk()->assertJsonCount(0,'items');
        UserBlock::query()->delete();
        DB::table('post_hides')->insert(['post_id'=>$p->id,'user_id'=>$viewer->id]);
        $this->getJson('/api/posts?feed_scope=for_you')->assertOk()->assertJsonCount(0,'items');
        $this->putJson("/api/posts/$p->id/repost")->assertNotFound();
    }
    public function test_repost_ordering_pagination_and_deletion(): void {
        $author=$this->person('author');$sharer=$this->person('sharer');$viewer=$this->person('viewer');
        UserFollow::create(['follower_id'=>$viewer->id,'followed_id'=>$author->id,'status'=>'accepted']);
        UserFollow::create(['follower_id'=>$viewer->id,'followed_id'=>$sharer->id,'status'=>'accepted']);
        $old=$this->makePost($author);$old->created_at=now()->subDays(5);$old->save();
        $new=$this->makePost($author);
        $this->travel(1)->seconds();
        PostRepost::create(['post_id'=>$old->id,'user_id'=>$sharer->id]);
        $this->actingAs($viewer,'sanctum');
        $this->getJson('/api/posts?feed_scope=for_you&per_page=1')->assertOk()->assertJsonPath('items.0.id',$old->id)->assertJsonPath('meta.total',2)->assertJsonPath('meta.has_more',true);
        $this->getJson('/api/posts?feed_scope=for_you&per_page=1&page=2')->assertOk()->assertJsonPath('items.0.id',$new->id);
        $old->delete();$this->assertDatabaseCount('post_reposts',0);
    }
    public function test_private_original_cannot_be_opened_through_detail(): void {
        $author=$this->person('author');$viewer=$this->person('viewer');$post=$this->makePost($author);
        $author->update(['is_private_account'=>true]);
        $this->actingAs($viewer,'sanctum')->getJson("/api/posts/$post->id")->assertNotFound();
    }

}
