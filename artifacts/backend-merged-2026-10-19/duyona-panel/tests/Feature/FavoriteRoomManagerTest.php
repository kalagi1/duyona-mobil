<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class FavoriteRoomManagerTest extends TestCase
{
    private User $viewer;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users', function (Blueprint $table) {
            $table->softDeletes();
            $table->string('username')->nullable();
            $table->string('role')->default('user');
            $table->string('profile_image')->nullable();
            $table->string('avatar_url')->nullable();
            $table->boolean('is_room_manager_candidate')->default(false);
            $table->boolean('is_banned')->default(false);
            $table->boolean('is_suspended')->default(false);
            $table->timestamp('suspended_until')->nullable();
        });
        foreach (['2026_02_03_112259_create_personal_access_tokens_table.php', '2026_02_03_120000_create_courses_table.php', '2026_02_03_120030_create_certificates_table.php', '2026_11_05_130000_create_favorite_room_managers_table.php'] as $file) {
            (require database_path('migrations/'.$file))->up();
        }
        Schema::table('courses', fn (Blueprint $table) => $table->boolean('is_room_training')->default(false));
        DB::table('courses')->insert(['id' => 1, 'title' => 'Masa eğitimi', 'is_room_training' => true]);
        $this->viewer = $this->user();
    }

    private function user(array $data = []): User
    {
        return User::forceCreate($data + ['name' => 'Deniz', 'email' => uniqid().'@example.test', 'password' => 'test-only-password']);
    }

    private function manager(array $data = []): User
    {
        $user = $this->user($data + ['is_room_manager_candidate' => true, 'profile_image' => 'profiles/person.jpg']);
        DB::table('certificates')->insert(['user_id' => $user->id, 'course_id' => 1]);

        return $user;
    }

    private function login(?User $user = null): void
    {
        app('auth')->forgetGuards();
        $this->withToken(($user ?? $this->viewer)->createToken('mobile')->plainTextToken);
    }

    public function test_directory_contains_only_active_eligible_managers_and_photo_names(): void
    {
        $manager = $this->manager();
        $admin = $this->user(['role' => 'admin']);
        $this->user(['is_room_manager_candidate' => true]);
        $this->manager(['is_banned' => true]);
        $this->manager(['is_suspended' => true]);
        $deleted = $this->manager();
        $deleted->delete();
        $notApproved = $this->manager(['is_room_manager_candidate' => false]);
        $this->login();
        $items = $this->getJson('/api/room-managers')->assertOk()->json('items');
        $this->assertEqualsCanonicalizing([$manager->id, $admin->id], array_column($items, 'id'));
        $row = collect($items)->firstWhere('id', $manager->id);
        $this->assertSame('Deniz', $row['name']);
        $this->assertSame('profiles/person.jpg', $row['profile_image']);
        $this->assertFalse($row['is_favorite']);
    }

    public function test_preferences_survive_new_login_and_are_isolated_by_account(): void
    {
        $manager = $this->manager();
        $this->login();
        $this->putJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $this->putJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $this->assertSame(1, DB::table('favorite_room_managers')->count());
        $this->login();
        $this->getJson('/api/room-managers?favorites_only=1')->assertOk()->assertJsonPath('items.0.id', $manager->id)->assertJsonPath('items.0.is_favorite', true);
        $other = $this->user();
        $this->login($other);
        $this->getJson('/api/room-managers?favorites_only=1')->assertOk()->assertJsonCount(0, 'items');
        $this->deleteJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $this->assertSame(1, DB::table('favorite_room_managers')->where('user_id', $this->viewer->id)->count());
        $this->login();
        $this->deleteJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $this->getJson('/api/room-managers?favorites_only=1')->assertOk()->assertJsonCount(0, 'items');
    }

    public function test_all_pages_are_available_and_inactive_favorites_cannot_be_added(): void
    {
        for ($i = 0; $i < 55; $i++) {
            $this->manager(['name' => 'Yönetici '.str_pad((string) $i, 2, '0', STR_PAD_LEFT)]);
        }
        $inactive = $this->manager(['is_banned' => true]);
        $normal = $this->user();
        $this->login();
        $first = $this->getJson('/api/room-managers')->assertOk()->assertJsonCount(50, 'items')->json();
        $last = $this->getJson('/api/room-managers?page=2')->assertOk()->assertJsonCount(5, 'items')->json();
        $this->assertSame(2, $first['meta']['last_page']);
        $this->assertCount(55, array_unique(array_merge(array_column($first['items'], 'id'), array_column($last['items'], 'id'))));
        $this->putJson('/api/room-managers/'.$inactive->id.'/favorite')->assertNotFound();
        $this->putJson('/api/room-managers/'.$normal->id.'/favorite')->assertNotFound();
    }

    public function test_suspended_manager_is_hidden_but_can_be_removed_and_expired_suspension_is_active(): void
    {
        $manager = $this->manager();
        $this->login();
        $this->putJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $manager->forceFill(['is_suspended' => true, 'suspended_until' => now()->addDay()])->save();
        $this->getJson('/api/room-managers?favorites_only=1')->assertJsonCount(0, 'items');
        $this->deleteJson('/api/room-managers/'.$manager->id.'/favorite')->assertOk();
        $this->assertSame(0, DB::table('favorite_room_managers')->count());
        $manager->forceFill(['suspended_until' => now()->subDay()])->save();
        $this->getJson('/api/room-managers')->assertJsonCount(1, 'items');
    }

    public function test_directory_requires_authentication(): void
    {
        $this->getJson('/api/room-managers')->assertUnauthorized();
    }
}
