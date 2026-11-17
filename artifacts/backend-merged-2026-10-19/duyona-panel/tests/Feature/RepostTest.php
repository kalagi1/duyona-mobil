<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User, Post, PostRepost, UserFollow, UserBlock, UserDeviceToken, UserNotification};
use App\Services\NotificationRealtime;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, DB, Http};
class RepostTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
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
        foreach (['2026_02_22_000001_create_user_follows_table','2026_02_11_000020_create_posts_table','2026_02_11_000021_create_post_media_table','2026_02_11_000022_create_post_likes_table','2026_02_13_000001_create_post_comments_table','2026_03_21_190000_create_user_blocks_table','2026_03_21_193000_create_post_saves_table','2026_03_26_150000_add_settings_to_posts_table','2026_05_23_220000_add_is_anonymous_to_posts_table','2026_06_04_210000_create_post_hides_table','2026_06_17_180000_add_agenda_id_to_posts_table','2026_10_22_120000_create_post_reposts_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
        (require database_path('migrations/2026_11_05_190000_add_reposts_allowed_to_posts_table.php'))->up();
        (require database_path('migrations/2026_11_01_220000_add_quoted_post_id_to_posts.php'))->up();
        foreach (['2026_02_07_000003_create_user_device_tokens_table',
            '2026_02_07_000004_create_user_notifications_table',
            '2026_03_01_000042_add_presence_to_user_device_tokens_table'] as $migration) {
            (require database_path("migrations/{$migration}.php"))->up();
        }
        config(['services.ably.key' => '']);
    }
    public function test_quote_has_own_author_and_hides_unavailable_original(): void {
        $author = $this->person('original'); $sharer = $this->person('quoter'); $viewer = $this->person('reader');
        $post = $this->makePost($author);
        $response = $this->actingAs($sharer, 'sanctum')->postJson("/api/posts/$post->id/quote", ['caption' => 'Benim düşüncem']);
        $response->assertCreated()->assertJsonPath('user_id', $sharer->id)->assertJsonPath('is_quote', true)
            ->assertJsonPath('quoted_post.id', $post->id)->assertJsonPath('quoted_post.user.id', $author->id);
        $id = $response->json('id');
        $this->getJson("/api/posts/$post->id")->assertOk()->assertJsonPath('reposts_count', 1)->assertJsonPath('quotes_count', 1);
        $this->putJson("/api/posts/$post->id/repost")->assertOk()->assertJsonPath('reposts_count', 2);
        $this->deleteJson("/api/posts/$post->id/repost")->assertOk()->assertJsonPath('reposts_count', 1);
        $this->getJson("/api/users/$sharer->id/posts")->assertOk()->assertJsonPath('items.0.is_quote', true);
        UserFollow::create(['follower_id' => $viewer->id, 'followed_id' => $sharer->id, 'status' => 'accepted']);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/posts?feed_scope=for_you')->assertOk()
            ->assertJsonPath('items.0.id', $id)->assertJsonPath('items.0.quoted_post.id', $post->id);
        $this->assertDatabaseHas('posts', ['id' => $id, 'quoted_post_id' => $post->id, 'caption' => 'Benim düşüncem']);
        $this->actingAs($viewer, 'sanctum')->getJson("/api/posts/$id")->assertOk()->assertJsonPath('quoted_post.id', $post->id);
        $author->update(['is_private_account' => true]);
        $this->getJson("/api/posts/$id")->assertOk()->assertJsonPath('quoted_post', null)->assertJsonPath('is_quote', true)->assertJsonMissingPath('quotedPost')->assertJsonMissingPath('quoted_post.user.email');
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Yorum'])->assertForbidden();
        $author->update(['is_private_account' => false]);
        UserBlock::create(['blocker_id' => $author->id, 'blocked_user_id' => $viewer->id]);
        $this->getJson("/api/posts/$id")->assertOk()->assertJsonPath('quoted_post', null);
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Yorum'])->assertForbidden();
        $this->postJson("/api/posts/$post->id/quote", ['caption' => ''])->assertUnprocessable();
        $post->delete();
        $this->getJson("/api/posts/$id")->assertOk()->assertJsonPath('quoted_post', null);
    }
    public function test_quote_rejects_ineligible_originals(): void {
        $author = $this->person('source'); $viewer = $this->person('quoteviewer'); $post = $this->makePost($author);
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Yorum'])->assertUnauthorized();
        $this->actingAs($viewer, 'sanctum');
        foreach (['is_anonymous', 'is_archived'] as $field) {
            $post->update([$field => true]);
            $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Yorum'])->assertForbidden();
            $post->update([$field => false]);
        }
        $this->postJson("/api/posts/$post->id/quote", ['caption' => str_repeat('x', 2001)])->assertUnprocessable();
        DB::table('post_hides')->insert(['post_id' => $post->id, 'user_id' => $viewer->id]);
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Yorum'])->assertNotFound();
        $this->assertDatabaseCount('posts', 1);
    }
    public function test_quote_of_quote_preserves_parent_and_bounded_source_in_every_list(): void {
        $author = $this->person('root'); $sharer = $this->person('middle'); $viewer = $this->person('last');
        $root = $this->makePost($author);
        $this->actingAs($sharer, 'sanctum');
        $middle = $this->postJson("/api/posts/$root->id/quote", ['caption' => 'Middle comment'])->assertCreated()->json('id');
        $this->actingAs($viewer, 'sanctum');
        $last = $this->postJson("/api/posts/$middle/quote", ['caption' => 'Last comment'])
            ->assertCreated()->assertJsonPath('quoted_post_id', $middle)
            ->assertJsonPath('quoted_post.caption', 'Middle comment')
            ->assertJsonPath('quoted_post.quoted_post.id', $root->id)
            ->assertJsonPath('quoted_post.quoted_post.is_quote', false)->json('id');
        $this->assertDatabaseHas('posts', ['id' => $last, 'quoted_post_id' => $middle]);
        $this->getJson("/api/posts/$last")->assertOk()->assertJsonPath('quoted_post.quoted_post.user.id', $author->id);
        $this->getJson("/api/users/$viewer->id/posts")->assertOk()->assertJsonPath('items.0.quoted_post.quoted_post.id', $root->id);
        UserFollow::create(['follower_id' => $author->id, 'followed_id' => $viewer->id, 'status' => 'accepted']);
        $this->actingAs($author, 'sanctum')->getJson('/api/posts?feed_scope=for_you')->assertOk()
            ->assertJsonPath('items.0.quoted_post.quoted_post.id', $root->id);
        $this->actingAs($viewer, 'sanctum')->postJson("/api/posts/$last/quote", ['caption' => 'Fourth level'])
            ->assertCreated()->assertJsonPath('quoted_post.id', $last)
            ->assertJsonPath('quoted_post.quoted_post.id', $middle)
            ->assertJsonPath('quoted_post.quoted_post.quote_chain_truncated', true)
            ->assertJsonPath('quoted_post.quoted_post.quoted_post', null);
    }

    public function test_nested_sources_obey_privacy_blocks_hides_and_deletion(): void {
        $author = $this->person('nestedroot'); $sharer = $this->person('nestedmiddle'); $viewer = $this->person('nestedviewer');
        $root = $this->makePost($author);
        $middle = Post::create(['user_id' => $sharer->id, 'caption' => 'Middle', 'quoted_post_id' => $root->id]);
        $last = Post::create(['user_id' => $viewer->id, 'caption' => 'Last', 'quoted_post_id' => $middle->id]);
        $this->actingAs($viewer, 'sanctum');
        $assertHidden = fn () => $this->getJson("/api/posts/$last->id")->assertOk()
            ->assertJsonPath('quoted_post.id', $middle->id)->assertJsonPath('quoted_post.quoted_post', null)
            ->assertJsonMissing(['caption' => 'Original content']);
        $author->update(['is_private_account' => true]); $assertHidden();
        $author->update(['is_private_account' => false]);
        foreach (['is_archived', 'is_anonymous'] as $field) {
            $root->update([$field => true]); $assertHidden(); $root->update([$field => false]);
        }
        $block = UserBlock::create(['blocker_id' => $author->id, 'blocked_user_id' => $viewer->id]);
        $assertHidden(); $block->delete();
        DB::table('post_hides')->insert(['post_id' => $root->id, 'user_id' => $viewer->id]);
        $assertHidden(); DB::table('post_hides')->delete();
        $root->delete(); $assertHidden();
        $middle->delete();
        $this->getJson("/api/posts/$last->id")->assertOk()->assertJsonPath('quoted_post', null);
    }

    public function test_cyclic_quote_data_stops_without_repeating_content(): void {
        $viewer = $this->person('cycle');
        $a = $this->makePost($viewer); $b = $this->makePost($viewer);
        $a->update(['quoted_post_id' => $b->id]); $b->update(['quoted_post_id' => $a->id]);
        $this->actingAs($viewer, 'sanctum')->getJson("/api/posts/$a->id")->assertOk()
            ->assertJsonPath('quoted_post.id', $b->id)->assertJsonPath('quoted_post.quoted_post', null);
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

    public function test_a_new_repost_notifies_the_author_once_and_opens_the_original_post(): void
    {
        (require database_path('migrations/2026_10_29_180000_create_notification_preferences_and_dispatches.php'))->up();
        Http::preventStrayRequests();
        Http::fake(['https://exp.host/*' => Http::response(['data' => [['status' => 'ok']]])]);
        $author = $this->person('author');
        $actor = $this->person('reposter');
        $actor->update(['name' => 'Psikolog Deniz']);
        $post = $this->makePost($author);
        $this->mock(NotificationRealtime::class, fn ($mock) => $mock->shouldReceive('changed')->once()->with($author->id));
        UserDeviceToken::create(['user_id' => $author->id, 'expo_push_token' => 'ExpoPushToken[author]']);

        $path = "/api/posts/{$post->id}/repost";
        $this->actingAs($actor, 'sanctum')->putJson($path)->assertOk();
        $this->putJson($path)->assertOk();
        $this->deleteJson($path)->assertOk();
        $this->actingAs($author, 'sanctum')->putJson($path)->assertOk();

        $notification = UserNotification::sole();
        $this->assertSame($author->id, $notification->user_id);
        $this->assertFalse($notification->is_read);
        $this->getJson('/api/notifications')
            ->assertJsonPath('0.data.type', 'post_repost')
            ->assertJsonPath('0.data.post_id', $post->id)
            ->assertJsonPath('0.data.actor_id', $actor->id);
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) =>
            $request[0]['to'] === 'ExpoPushToken[author]' &&
            $request[0]['data']['post_id'] === $post->id &&
            $request[0]['data']['type'] === 'post_repost'
        );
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

    public function test_own_profile_exposes_saved_count_and_premium_author(): void {
        $author=$this->person('savedAuthor');$viewer=$this->person('savedViewer');$post=$this->makePost($author);
        $author->forceFill(['is_premium'=>true,'premium_until'=>now()->addMonth()])->save();
        \App\Models\PostSave::create(['post_id'=>$post->id,'user_id'=>$viewer->id]);
        $this->actingAs($author,'sanctum')->getJson("/api/users/$author->id/posts")
            ->assertOk()->assertJsonPath('items.0.saves_count',1)->assertJsonPath('items.0.user.is_premium',true);
    }
    public function test_public_profile_premium_badge_tracks_expiry(): void {
        $viewer = $this->person('viewer');
        $target = $this->person('premium');
        $this->actingAs($viewer, 'sanctum');
        foreach ([[true, now()->addDay(), true], [true, now()->subDay(), false], [false, now()->addDay(), false], [true, null, true]] as [$enabled, $until, $expected]) {
            $target->update(['is_premium' => $enabled, 'premium_until' => $until]);
            $this->getJson("/api/users/{$target->id}/profile")->assertOk()->assertJsonPath('is_premium', $expected);
        }
    }

    public function test_author_can_disable_reposts_and_enable_them_again(): void {
        $author = $this->person('permissionOwner');
        $viewer = $this->person('permissionViewer');
        $post = $this->makePost($author);
        $this->assertTrue($post->fresh()->reposts_allowed);
        $this->actingAs($viewer, 'sanctum')->putJson("/api/posts/$post->id/repost")->assertOk();
        $this->actingAs($author, 'sanctum')->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => false])
            ->assertOk()->assertJsonPath('reposts_allowed', false)->assertJsonPath('can_repost', false);
        $this->assertFalse($post->fresh()->reposts_allowed);
        $this->assertFalse(Post::whereKey($post->id)->repostable()->exists());
        $this->actingAs($viewer, 'sanctum')->getJson("/api/posts/$post->id")
            ->assertOk()->assertJsonPath('reposts_allowed', false)->assertJsonPath('can_repost', false);
        $this->putJson("/api/posts/$post->id/repost")->assertForbidden();
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Alıntı'])->assertForbidden();
        $this->deleteJson("/api/posts/$post->id/repost")->assertOk()->assertJsonPath('reposted_by_me', false);
        $this->assertDatabaseCount('post_reposts', 0);
        $this->actingAs($author, 'sanctum')->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => true])
            ->assertOk()->assertJsonPath('reposts_allowed', true)->assertJsonPath('can_repost', true);
        $this->assertTrue($post->fresh()->reposts_allowed);
        $this->actingAs($viewer, 'sanctum')->putJson("/api/posts/$post->id/repost")->assertOk();
        $this->postJson("/api/posts/$post->id/quote", ['caption' => 'Alıntı'])->assertCreated();
        $this->getJson("/api/posts/$post->id")->assertOk()->assertJsonPath('can_repost', true);
    }

    public function test_repost_permission_is_owner_only_validated_and_preserved_by_other_settings(): void {
        $author = $this->person('settingsOwner'); $viewer = $this->person('settingsViewer');
        $post = $this->makePost($author);
        $this->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => false])->assertUnauthorized();
        $this->actingAs($viewer, 'sanctum')->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => false])->assertForbidden();
        $this->assertTrue($post->fresh()->reposts_allowed);
        $this->actingAs($author, 'sanctum')->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => null])->assertUnprocessable();
        $this->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => 'no'])->assertUnprocessable();
        $this->patchJson("/api/posts/$post->id/settings", ['reposts_allowed' => false])->assertOk();
        $this->patchJson("/api/posts/$post->id/settings", ['comments_closed' => true])->assertOk()
            ->assertJsonPath('reposts_allowed', false)->assertJsonPath('comments_closed', true);
        $this->assertFalse($post->fresh()->reposts_allowed);
    }

}
