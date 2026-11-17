<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User, Post, PostComment, UserFollow, PostSave};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
class ProfilePrivacyTest extends TestCase
{
    protected function setUp(): void {
        parent::setUp();
        $this->assertSame('sqlite',config('database.default'));
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        config(['app.key'=>'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users',function(Blueprint $t){
            $t->boolean('is_premium')->default(false); $t->timestamp('premium_until')->nullable();
            $t->text('bio')->nullable(); $t->string('city')->nullable(); $t->string('phone')->nullable(); $t->string('username')->nullable(); $t->string('role')->default('user');
            $t->string('profile_image')->nullable(); $t->string('avatar_url')->nullable();
            $t->boolean('is_psychologist_approved')->default(false); $t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);$t->softDeletes();
        });
        foreach (['2026_02_22_000001_create_user_follows_table','2026_02_11_000020_create_posts_table','2026_02_11_000021_create_post_media_table','2026_02_11_000022_create_post_likes_table','2026_02_13_000001_create_post_comments_table','2026_03_21_190000_create_user_blocks_table','2026_03_21_193000_create_post_saves_table','2026_03_26_150000_add_settings_to_posts_table','2026_05_23_220000_add_is_anonymous_to_posts_table','2026_06_04_210000_create_post_hides_table','2026_06_17_180000_add_agenda_id_to_posts_table','2026_10_22_120000_create_post_reposts_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
        (require database_path('migrations/2026_11_05_190000_add_reposts_allowed_to_posts_table.php'))->up();
        (require database_path('migrations/2026_11_01_220000_add_quoted_post_id_to_posts.php'))->up();
        foreach (['2026_05_16_171500_create_post_comment_likes_table', '2026_10_22_150000_add_image_path_to_post_comments_table', '2026_02_07_000004_create_user_notifications_table'] as $name) (require database_path('migrations/'.$name.'.php'))->up();
        $this->mock(\App\Services\ExpoPushService::class, function ($mock) {
            $mock->shouldReceive('createNotification')->andReturn(new \App\Models\UserNotification);
            $mock->shouldReceive('sendPushToUser')->andReturn(null);
        });
    }

    private function person(string $name): User {
        return User::create(['name'=>$name, 'email'=>"$name@example.test", 'password'=>'test-password', 'bio'=>'Biyografi', 'city'=>'İstanbul']);
    }
    public function test_profile_badge_matches_the_stored_premium_flag_even_when_membership_expired(): void
    {
        foreach ([
            '2026_02_03_120000_create_courses_table',
            '2026_02_03_120030_create_certificates_table',
            '2026_02_03_230010_create_user_educations_table',
            '2026_02_04_000000_create_allowed_departments_table',
            '2026_02_07_000002_add_approval_to_user_educations_table',
            '2026_02_09_000001_create_service_areas_table',
            '2026_02_09_000002_create_psychologist_service_area_table',
            '2026_04_04_210000_add_is_room_training_to_courses_table',
        ] as $migration) {
            (require database_path("migrations/{$migration}.php"))->up();
        }
        $owner = $this->person('premium-owner');
        $viewer = $this->person('premium-viewer');
        $owner->update(['is_premium' => 1, 'premium_until' => now()->subDay()]);

        $this->actingAs($owner, 'sanctum')->getJson('/api/profile')->assertOk()
            ->assertJsonPath('has_premium_badge', true)->assertJsonPath('is_premium', false);
        $this->actingAs($viewer, 'sanctum')->getJson("/api/users/$owner->id/profile")->assertOk()
            ->assertJsonPath('has_premium_badge', true)->assertJsonPath('is_premium', false);

        $owner->update(['is_premium' => 0]);
        $this->getJson("/api/users/$owner->id/profile")->assertOk()
            ->assertJsonPath('has_premium_badge', false);
    }

    public function test_privacy_save_and_reopen_preserve_other_fields(): void {
        $owner=$this->person('owner');
        $this->actingAs($owner,'sanctum')->putJson('/api/profile',['is_private_account'=>true])->assertOk()->assertJsonPath('is_private_account',true);
        $this->assertTrue($owner->fresh()->is_private_account);
        $this->assertSame('Biyografi',$owner->fresh()->bio);
        $this->assertSame('İstanbul',$owner->fresh()->city);
        $this->getJson("/api/users/$owner->id/profile")->assertOk()->assertJsonPath('is_private_account',true);
        $this->putJson('/api/profile',['is_private_account'=>'invalid'])->assertUnprocessable();
        $this->assertTrue($owner->fresh()->is_private_account);
        $this->putJson('/api/profile',['is_private_account'=>false])->assertOk()->assertJsonPath('is_private_account',false);
        $this->assertFalse($owner->fresh()->is_private_account);
    }
    public function test_second_account_cannot_use_old_post_urls_saves_comments_or_feeds_after_hiding(): void {
        $owner=$this->person('source'); $viewer=$this->person('reader');
        $post=Post::create(['user_id'=>$owner->id,'caption'=>'Gizli içerik']);
        $comment=PostComment::create(['post_id'=>$post->id,'user_id'=>$owner->id,'body'=>'Gizli yorum']);
        PostSave::create(['post_id'=>$post->id,'user_id'=>$viewer->id]);
        $this->actingAs($viewer,'sanctum')->getJson("/api/posts/$post->id")->assertOk();
        $this->actingAs($owner,'sanctum')->putJson('/api/profile',['is_private_account'=>true])->assertOk();
        $this->actingAs($viewer,'sanctum');
        $this->getJson("/api/users/$owner->id/profile")->assertOk()->assertJsonPath('can_view_posts',false);
        $this->getJson("/api/users/$owner->id/posts")->assertOk()->assertJsonPath('locked',true)->assertJsonCount(0,'items');
        foreach (["/api/posts/$post->id","/api/posts/$post->id/comments","/api/posts/$post->id/likes"] as $url) $this->getJson($url)->assertNotFound();
        foreach (["/api/posts/$post->id/like","/api/posts/$post->id/save","/api/posts/$post->id/comments","/api/comments/$comment->id/like"] as $url) $this->postJson($url,['body'=>'İzinsiz'])->assertNotFound();
        $this->getJson('/api/posts/saved')->assertOk()->assertJsonCount(0);
        foreach (['discover','for_you','agenda','all'] as $scope) $this->getJson("/api/posts?feed_scope=$scope")->assertOk()->assertJsonMissing(['caption'=>'Gizli içerik']);
        $this->getJson("/api/users/$owner->id/followers")->assertForbidden();
        $this->getJson("/api/users/$owner->id/following")->assertForbidden();
        $this->actingAs($owner,'sanctum')->putJson('/api/profile',['is_private_account'=>false])->assertOk();
        $this->actingAs($viewer,'sanctum')->getJson("/api/posts/$post->id")->assertOk();
        $this->getJson('/api/posts/saved')->assertOk()->assertJsonPath('0.id',$post->id);
        $this->getJson("/api/posts/$post->id/comments")->assertOk()->assertJsonPath('0.body','Gizli yorum');
        $this->getJson("/api/users/$owner->id/profile")->assertOk()->assertJsonPath('can_view_posts',true);
    }
    public function test_follow_request_requires_acceptance_and_unfollow_revokes_access(): void {
        $owner=$this->person('private'); $viewer=$this->person('follower');
        $owner->update(['is_private_account'=>true]);
        $post=Post::create(['user_id'=>$owner->id,'caption'=>'Takipçilere özel']);
        $this->actingAs($viewer,'sanctum')->postJson("/api/users/$owner->id/follow")->assertOk()->assertJsonPath('follow_status','requested')->assertJsonPath('can_view_posts',false);
        $follow=UserFollow::where('follower_id',$viewer->id)->firstOrFail();
        $this->getJson("/api/posts/$post->id")->assertNotFound();
        $this->postJson("/api/follows/$follow->id/accept")->assertForbidden();
        $this->actingAs($owner,'sanctum')->postJson("/api/follows/$follow->id/accept")->assertOk();
        $this->getJson("/api/posts/$post->id")->assertOk();
        $this->actingAs($viewer,'sanctum')->getJson("/api/posts/$post->id")->assertOk();
        $this->getJson("/api/users/$owner->id/posts")->assertOk()->assertJsonPath('items.0.id',$post->id);
        $this->getJson("/api/users/$owner->id/profile")->assertOk()->assertJsonPath('can_view_posts',true);
        $this->getJson("/api/users/$owner->id/followers")->assertOk();
        $this->postJson("/api/users/$owner->id/follow")->assertOk()->assertJsonPath('can_view_posts',false);
        $this->getJson("/api/posts/$post->id")->assertNotFound();
    }
    public function test_removing_a_follower_only_ends_the_incoming_follow(): void
    {
        $owner = $this->person('remove-owner');
        $follower = $this->person('remove-follower');
        $owner->update(['is_private_account' => true]);
        $incoming = UserFollow::create(['follower_id' => $follower->id, 'followed_id' => $owner->id, 'status' => 'accepted']);
        $outgoing = UserFollow::create(['follower_id' => $owner->id, 'followed_id' => $follower->id, 'status' => 'accepted']);
        $path = "/api/users/{$owner->id}/followers/{$follower->id}";

        $this->actingAs($follower, 'sanctum')->deleteJson($path)->assertForbidden();
        $this->actingAs($owner, 'sanctum')->deleteJson($path)->assertOk()->assertJsonPath('status', 'removed');
        $this->assertModelMissing($incoming);
        $this->assertModelExists($outgoing);
        $this->getJson("/api/users/{$owner->id}/followers")->assertOk()->assertJsonCount(0);
    }

    public function test_only_accepted_followers_keep_access_after_switching_to_private(): void {
        $owner=$this->person('existingowner');
        $post=Post::create(['user_id'=>$owner->id,'caption'=>'İçerik']);
        foreach (['accepted','pending','rejected'] as $status) {
            $viewer=$this->person($status);
            UserFollow::create(['follower_id'=>$viewer->id,'followed_id'=>$owner->id,'status'=>$status]);
        }
        $this->actingAs($owner,'sanctum')->putJson('/api/profile',['is_private_account'=>true])->assertOk();
        foreach (['accepted','pending','rejected'] as $status) {
            $viewer=User::where('name',$status)->firstOrFail();
            $result=$this->actingAs($viewer,'sanctum')->getJson("/api/posts/$post->id");
            $status==='accepted' ? $result->assertOk() : $result->assertNotFound();
        }
    }
}
