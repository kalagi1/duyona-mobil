<?php
namespace Tests\Feature;

use Tests\TestCase;
use App\Models\{User, Post, UserBlock, PostHide};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class HashtagSearchTest extends TestCase
{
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
    }

    private function person(string $name): User
    {
        return User::create(['name' => $name, 'email' => $name.'@example.test', 'password' => 'test-password']);
    }

    public function test_popular_partial_and_missing_tags_use_existing_public_posts(): void
    {
        $viewer = $this->person('viewer');
        $author = $this->person('author');
        Post::create(['user_id' => $author->id, 'caption' => '#kaygi #kaygi #mutluluk', 'tags' => ['kaygi', 'tur:poem', 'dusunce-paylas']]);
        Post::create(['user_id' => $author->id, 'caption' => '#kaygi #umut']);
        Post::create(['user_id' => $author->id, 'caption' => 'Not', 'tags' => ['topics' => ['psikoloji'], 'user_tags' => [['username' => 'hidden']]]]);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/hashtags')->assertOk()
            ->assertJsonPath('items.0.tag', 'kaygi')->assertJsonPath('items.0.posts_count', 2)
            ->assertJsonCount(4, 'items');
        $this->getJson('/api/hashtags?q=kay')->assertOk()->assertExactJson(['items' => [['tag' => 'kaygi', 'posts_count' => 2]]]);
        $this->getJson('/api/hashtags?q=olmayan')->assertOk()->assertExactJson(['items' => []]);
        $this->getJson('/api/hashtags?limit=1')->assertOk()->assertJsonCount(1, 'items');
    }

    public function test_private_hidden_archived_and_blocked_posts_do_not_supply_suggestions(): void
    {
        $viewer = $this->person('reader');
        $author = $this->person('visible');
        $private = $this->person('private');
        $private->update(['is_private_account' => true]);
        $blocked = $this->person('blocked');
        UserBlock::create(['blocker_id' => $blocked->id, 'blocked_user_id' => $viewer->id]);
        Post::create(['user_id' => $author->id, 'caption' => '#acik']);
        Post::create(['user_id' => $private->id, 'caption' => '#gizli']);
        Post::create(['user_id' => $blocked->id, 'caption' => '#engelli']);
        Post::create(['user_id' => $author->id, 'caption' => '#arsiv', 'is_archived' => true]);
        Post::create(['user_id' => $author->id, 'caption' => '#topluluk', 'tags' => [Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST]]);
        $hidden = Post::create(['user_id' => $author->id, 'caption' => '#sakli']);
        PostHide::create(['post_id' => $hidden->id, 'user_id' => $viewer->id]);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/hashtags')->assertOk()
            ->assertExactJson(['items' => [['tag' => 'acik', 'posts_count' => 1]]]);
    }

    public function test_selected_tag_opens_existing_hashtag_feed(): void
    {
        $viewer = $this->person('feedviewer');
        $author = $this->person('feedauthor');
        $post = Post::create(['user_id' => $author->id, 'caption' => '#kaygi Bir not']);
        $topicPost = Post::create(['user_id' => $author->id, 'caption' => 'Etiketli not', 'tags' => ['topics' => ['psikoloji']]]);
        Post::create(['user_id' => $author->id, 'caption' => '#mutluluk']);
        $this->actingAs($viewer, 'sanctum')->getJson('/api/posts?feed_scope=hashtag&public_only=1&hashtag=kaygi&per_page=30')
            ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $post->id);
        $this->getJson('/api/posts?feed_scope=hashtag&public_only=1&hashtag=psikoloji&per_page=30')
            ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $topicPost->id);
    }

    public function test_unicode_tags_metadata_and_internal_tags_are_handled(): void
    {
        $service = new \App\Services\HashtagCatalog;
        $posts = [(object) ['caption' => '#İYİLİK #iyilik #ışık\n\n__DUYONA_TEXT_POST_META__={"color":"#FFFFFF"}', 'tags' => ['gizlilik:public', 'tur:poem']]];
        $items = $service->suggestions($posts, 'İYİ');
        $this->assertSame([['tag' => 'iyilik', 'posts_count' => 1]], $items);
        $this->assertCount(2, $service->suggestions($posts));
    }

    public function test_endpoint_requires_authentication_and_validates_input(): void
    {
        $this->getJson('/api/hashtags')->assertUnauthorized();
        $this->actingAs($this->person('validator'), 'sanctum')->getJson('/api/hashtags?limit=100')->assertUnprocessable();
    }
}
