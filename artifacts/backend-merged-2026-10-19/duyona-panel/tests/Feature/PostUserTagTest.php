<?php
namespace Tests\Feature;

use Tests\TestCase;
use App\Models\{User, Post, UserBlock, PostHide};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

class PostUserTagTest extends TestCase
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
        (require database_path('migrations/2026_11_05_180000_add_user_tags_to_posts_table.php'))->up();
        Schema::table('posts', function (Blueprint $table) {
            $table->string('title')->nullable();
            $table->string('music_path')->nullable();
            $table->unsignedInteger('music_duration_seconds')->nullable();
            $table->string('video_path')->nullable();
            $table->unsignedInteger('video_duration_seconds')->nullable();
        });
        \Illuminate\Support\Facades\Storage::fake('public');
        \Illuminate\Support\Facades\Http::fake();
        $this->mock(\App\Services\ContentModerationService::class, fn ($mock) => $mock->shouldReceive('moderate')->andReturn(['blocked' => false]));
    }

    public function test_person_tags_survive_multipart_and_json_publication_and_reload(): void
    {
        $author = User::create(['name' => 'Author', 'email' => 'author@example.test', 'password' => 'password']);
        $person = User::create(['name' => 'Person', 'email' => 'person@example.test', 'password' => 'password']);
        $this->actingAs($author, 'sanctum');
        foreach (['multipart', 'json'] as $transport) {
            $tags = [
                ['user_id' => (string) $person->id, 'username' => 'person', 'name' => 'Person', 'x' => 0.25, 'y' => 0.5, 'asset_key' => 'photo-a', 'asset_index' => 0],
                ['user_id' => (string) $author->id, 'username' => 'author', 'name' => 'Author', 'x' => 0.7, 'y' => 0.8, 'asset_key' => 'photo-b', 'asset_index' => 1],
            ];
            $payload = ['caption' => 'Photo', 'tags' => json_encode(['topics' => ['psikoloji'], 'user_tags' => $tags])];
            if ($transport === 'multipart') {
                $payload['images'] = [\Illuminate\Http\UploadedFile::fake()->image('a.jpg'), \Illuminate\Http\UploadedFile::fake()->image('b.jpg')];
                $response = $this->post('/api/posts', $payload, ['Accept' => 'application/json']);
            } else {
                $png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
                $payload['images_base64'] = [$png, $png];
                $response = $this->postJson('/api/posts', $payload);
            }
            $response->assertCreated()->assertJsonPath('tags', ['psikoloji'])->assertJsonCount(2, 'user_tags');
            $id = $response->json('id');
            $this->assertSame($tags, Post::findOrFail($id)->user_tags);
            $this->getJson('/api/posts/'.$id)->assertOk()->assertJsonPath('user_tags', $tags)->assertJsonCount(2, 'media');
        }
    }

    public function test_invalid_person_or_photo_index_cannot_be_saved(): void
    {
        $author = User::create(['name' => 'Author', 'email' => 'author@example.test', 'password' => 'password']);
        $this->actingAs($author, 'sanctum');
        foreach ([['user_id' => 99999, 'asset_index' => 0], ['user_id' => $author->id, 'asset_index' => 3]] as $invalid) {
            $this->post('/api/posts', [
                'caption' => 'Photo', 'images' => [\Illuminate\Http\UploadedFile::fake()->image('a.jpg')],
                'tags' => json_encode(['user_tags' => [array_merge(['x' => 0.5, 'y' => 0.5], $invalid)]]),
            ], ['Accept' => 'application/json'])->assertUnprocessable();
        }
        $this->assertDatabaseCount('posts', 0);
    }
}
