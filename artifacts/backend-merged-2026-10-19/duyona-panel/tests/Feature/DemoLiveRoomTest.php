<?php
namespace Tests\Feature;

use App\Models\{Room, User};
use Database\Seeders\DemoLiveRoomSeeder;
use App\Http\Controllers\Api\{RoomController, LivekitTokenController};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, DB};
use Illuminate\Http\Request;
use Laravel\Sanctum\Sanctum;

class DemoLiveRoomTest extends \Tests\TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key' => 'base64:'.base64_encode(str_repeat('t', 32))]);
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        Schema::create('rooms', function (Blueprint $t) {
            $t->id();
            foreach (['room_id','room_title','description','room_mode','room_cover','ended_reason','tags'] as $name) $t->string($name)->nullable();
            foreach (['user_id','category_id','max_participants'] as $name) $t->integer($name)->nullable();
            foreach (['is_ended','allow_anonymous','allow_mic','allow_questions','allow_donation'] as $name) $t->boolean($name)->default(false);
            foreach (['scheduled_at','join_window_opened_at','owner_left_at'] as $name) $t->timestamp($name)->nullable();
            $t->timestamps();
        });
        Schema::create('livekit_settings', fn (Blueprint $t) => $t->id());
        Schema::create('room_join_requests', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('room_id');
            $t->unsignedBigInteger('requester_id');
            $t->string('status');
            $t->boolean('is_anonymous')->default(false);
            $t->timestamps();
        });
        Schema::create('room_categories', function (Blueprint $t) { $t->id(); $t->string('title'); });
        Schema::create('users', function (Blueprint $t) {
            $t->id();
            foreach (['name','username','avatar_url','profile_image','role'] as $name) $t->string($name)->nullable();
            $t->softDeletes();
            $t->timestamps();
        });
        Schema::table('room_categories', fn (Blueprint $t) => $t->timestamps());
        Schema::table('users', function (Blueprint $t) {
            $t->boolean('is_banned')->default(false); $t->boolean('is_suspended')->default(false);
            $t->boolean('is_premium')->default(false);
            $t->timestamp('premium_until')->nullable();
        });
        Schema::table('livekit_settings', function (Blueprint $t) {
            foreach (['ws_url','api_key','api_secret'] as $name) $t->string($name)->nullable();
        });
        DB::table('users')->insert(['id'=>1, 'name'=>'Test Owner', 'role'=>'admin']);
        $this->travelTo(now()->startOfSecond());
    }
    private function seedRoom(): Room
    {
        $seeder = app(DemoLiveRoomSeeder::class); $seeder->run(1); return $seeder->room;
    }
    private function demoRequest(array $query = []): Request
    {
        $request = Request::create('/api/rooms', 'GET', $query);
        $request->setUserResolver(fn () => User::find(1)); return $request;
    }
    public function test_seed_is_idempotent_and_does_not_extend_lifetime(): void
    {
        $room = $this->seedRoom(); $deadline = $room->demoExpiresAt()->toIso8601String();
        $this->travel(4)->minutes(); $again = $this->seedRoom();
        $this->assertSame($room->id, $again->id);
        $this->assertSame($deadline, $again->demoExpiresAt()->toIso8601String());
        $this->assertSame('Deneme', $room->room_title);
        $this->assertSame(1, Room::count());
    }

    public function test_selected_room_cover_is_saved_and_listed_for_other_users(): void
    {
        Schema::create('room_category_reminder_preferences', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('category_id');
            $table->unsignedBigInteger('user_id');
        });
        DB::table('room_categories')->insert(['id' => 1, 'title' => 'Destek']);
        DB::table('users')->insert(['id' => 2, 'name' => 'Katılımcı', 'role' => 'user']);
        Sanctum::actingAs(User::findOrFail(1));
        $payload = [
            'room_title' => 'Sahil Sohbeti',
            'description' => 'Grup sohbeti',
            'category_id' => 1,
            'room_mode' => 'planned',
            'scheduled_at' => now()->addHour()->toIso8601String(),
            'allow_mic' => false,
            'allow_questions' => true,
            'allow_donation' => false,
        ];

        $this->postJson('/api/rooms', [...$payload, 'cover_preset' => 'missing'])
            ->assertUnprocessable()->assertJsonValidationErrors('cover_preset');
        $roomId = $this->postJson('/api/rooms', [...$payload, 'cover_preset' => 'sahil'])
            ->assertOk()->assertJsonPath('room_cover', 'preset:sahil')->json('room_id');
        $this->assertDatabaseHas('rooms', ['room_id' => $roomId, 'room_cover' => 'preset:sahil']);

        Sanctum::actingAs(User::findOrFail(2));
        $this->getJson('/api/rooms?include_counts=1')->assertOk()
            ->assertJsonFragment(['room_id' => $roomId, 'room_cover' => 'preset:sahil']);
        $this->getJson('/api/rooms/'.$roomId)->assertOk()->assertJsonPath('room_cover', 'preset:sahil');
    }

    public function test_room_questions_are_private_to_the_host_and_retries_do_not_duplicate_them(): void
    {
        (require database_path('migrations/2026_11_16_000001_create_room_questions_table.php'))->up();
        $room = $this->seedRoom();
        DB::table('users')->insert([
            ['id' => 2, 'name' => 'Deniz', 'role' => 'user'],
            ['id' => 3, 'name' => 'Ece', 'role' => 'user'],
        ]);
        DB::table('room_join_requests')->insert([
            'room_id' => $room->id, 'requester_id' => 2, 'status' => 'approved', 'is_anonymous' => true,
        ]);
        $url = "/api/rooms/{$room->room_id}/questions";
        $payload = ['question' => 'Bu soruyu kim görebilir?', 'client_question_id' => '42-a'];

        Sanctum::actingAs(User::findOrFail(3));
        $this->postJson($url, $payload)->assertForbidden();
        $this->getJson($url)->assertForbidden();

        Sanctum::actingAs(User::findOrFail(2));
        $id = $this->postJson($url, $payload)->assertCreated()->assertJsonPath('sender', 'Rumuz')->json('id');
        $this->postJson($url, $payload)->assertOk()->assertJsonPath('id', $id);
        $this->getJson($url)->assertForbidden();

        Sanctum::actingAs(User::findOrFail(1));
        $result = $this->getJson($url)->assertOk()->assertJsonCount(1, 'questions')
            ->assertJsonPath('questions.0.id', $id)
            ->assertJsonPath('questions.0.question', $payload['question'])
            ->assertJsonPath('questions.0.sender', 'Rumuz');
        $this->assertArrayNotHasKey('userId', $result->json('questions.0'));
        $this->getJson($url.'?after_id='.$id)->assertOk()->assertExactJson(['questions' => []]);
    }
    public function test_empty_demo_is_visible_without_fabricated_participants(): void
    {
        $room = $this->seedRoom();
        $list = app(RoomController::class)->index($this->demoRequest(['status'=>'live','include_counts'=>1]))->getData(true);
        $this->assertSame($room->room_id, $list[0]['room_id']);
        $this->assertTrue($list[0]['is_demo']);
        $this->assertSame(0, $list[0]['participant_count']);
    }
    public function test_demo_ignores_absent_owner_until_absolute_deadline_then_closes(): void
    {
        $room = $this->seedRoom(); $room->update(['owner_left_at'=>now()]);
        $normal = Room::forceCreate(['room_id'=>'normal-room','room_title'=>'Real','user_id'=>1,'room_mode'=>'live','is_ended'=>false]);
        $this->travel(19)->minutes();
        $this->artisan('rooms:close-stale')->assertSuccessful();
        $this->assertFalse($room->fresh()->is_ended);
        $this->travel(1)->minutes();
        $this->artisan('rooms:close-stale')->assertSuccessful();
        $this->assertTrue($room->fresh()->is_ended);
        $this->assertSame('demo_timeout', $room->fresh()->ended_reason);
        $this->assertFalse($normal->fresh()->is_ended);
    }
    public function test_read_request_enforces_expiry_even_without_scheduler(): void
    {
        $room = $this->seedRoom(); $this->travel(20)->minutes();
        $payload = app(RoomController::class)->show($this->demoRequest(), $room->room_id)->getData(true);
        $this->assertTrue($payload['is_ended']);
        $this->assertSame('demo_timeout', $payload['ended_reason']);
    }
    public function test_closed_demo_cannot_receive_new_livekit_token(): void
    {
        $room = $this->seedRoom(); $room->update(['is_ended'=>true]);
        DB::table('livekit_settings')->insert(['ws_url'=>'wss://invalid.test','api_key'=>'test','api_secret'=>'test']);
        $request = Request::create('/api/rooms/token', 'POST', ['room_id'=>$room->room_id]);
        $request->setUserResolver(fn () => User::find(1));
        $this->assertSame(410, app(LivekitTokenController::class)->token($request)->status());
    }

    public function test_livekit_token_carries_role_and_verified_premium_status_for_named_participants(): void
    {
        $room = $this->seedRoom();
        DB::table('livekit_settings')->insert(['ws_url' => 'wss://invalid.test', 'api_key' => 'test', 'api_secret' => 'test']);
        $user = User::findOrFail(1);
        $user->forceFill(['role' => 'psychologist', 'is_premium' => true, 'premium_until' => now()->addDay(), 'profile_image' => 'profiles/deniz.jpg', 'avatar_url' => 'profiles/avatar.jpg'])->save();
        $issue = function (string $displayName) use ($room, $user): array {
            $request = Request::create('/api/rooms/token', 'POST', ['room_id' => $room->room_id, 'display_name' => $displayName]);
            $request->setUserResolver(fn () => $user);
            $response = app(LivekitTokenController::class)->token($request);
            $this->assertSame(200, $response->status());
            $claims = json_decode(base64_decode(strtr(explode('.', $response->getData(true)['token'])[1], '-_', '+/')), true, flags: JSON_THROW_ON_ERROR);
            return json_decode($claims['metadata'], true, flags: JSON_THROW_ON_ERROR);
        };

        $named = $issue('Deniz');
        $this->assertSame('psychologist', $named['role']);
        $this->assertTrue($named['is_premium']);
        $this->assertSame($user->premium_until->toIso8601String(), $named['premium_until']);
        $this->assertStringEndsWith('/profiles/deniz.jpg', $named['profile_image']);
        $this->assertStringEndsWith('/profiles/avatar.jpg', $named['avatar_url']);
        $anonymous = $issue('Rumuz');
        $this->assertTrue($anonymous['is_anonymous']);
        $this->assertArrayNotHasKey('profile_image', $anonymous);
        $this->assertArrayNotHasKey('avatar_url', $anonymous);
        $this->assertArrayNotHasKey('role', $anonymous);
        $this->assertArrayNotHasKey('is_premium', $anonymous);
        $user->is_premium = false;
        $this->assertFalse($issue('Deniz')['is_premium']);
    }

    public function test_room_presence_never_looks_up_photos_for_anonymous_livekit_participants(): void
    {
        User::findOrFail(1)->forceFill(['profile_image' => 'profiles/real.jpg'])->save();
        $extractAvatars = new \ReflectionMethod(RoomController::class, 'extractParticipantAvatars');
        $legacy = new \Livekit\ParticipantInfo(['identity' => '1', 'name' => 'Rumuz', 'metadata' => '{"profile_image":"profiles/legacy.jpg"}']);
        $current = new \Livekit\ParticipantInfo(['identity' => '1', 'name' => 'Rumuz', 'metadata' => '{"is_anonymous":true}']);
        $named = new \Livekit\ParticipantInfo(['identity' => '1', 'name' => 'Deniz']);

        foreach ([$legacy, $current] as $anonymous) {
            $avatars = $extractAvatars->invoke(app(RoomController::class), [$anonymous]);
            $this->assertSame('Rumuz', $avatars[0]['name']);
            $this->assertTrue($avatars[0]['is_anonymous']);
            $this->assertNull($avatars[0]['profile_image']);
            $this->assertNull($avatars[0]['avatar_url']);
        }
        $avatars = $extractAvatars->invoke(app(RoomController::class), [$named]);
        $this->assertStringEndsWith('/profiles/real.jpg', $avatars[0]['profile_image']);
        $avatars = $extractAvatars->invoke(app(RoomController::class), [$named], [1]);
        $this->assertSame('Rumuz', $avatars[0]['name']);
        $this->assertNull($avatars[0]['profile_image']);
    }

    public function test_approved_entry_mode_overrides_a_stale_name_and_keeps_anonymous_photos_private(): void
    {
        $room = $this->seedRoom();
        DB::table('livekit_settings')->insert(['ws_url' => 'wss://invalid.test', 'api_key' => 'test', 'api_secret' => 'test']);
        DB::table('users')->insert(['id' => 2, 'name' => 'Deniz', 'role' => 'user', 'profile_image' => 'profiles/deniz.jpg']);
        DB::table('room_join_requests')->insert([
            'room_id' => $room->id, 'requester_id' => 2, 'status' => 'approved', 'is_anonymous' => true,
        ]);
        Sanctum::actingAs(User::findOrFail(1));
        $this->getJson("/api/rooms/{$room->room_id}/join-requests")->assertOk()
            ->assertJsonPath('anonymous_participant_ids', [2]);

        Sanctum::actingAs(User::findOrFail(2));
        $url = '/api/rooms/token';
        $anonymous = $this->postJson($url, ['room_id' => $room->room_id, 'display_name' => 'Deniz'])
            ->assertOk()->assertJsonPath('display_name', 'Rumuz')->assertJsonPath('is_anonymous', true)
            ->json('token');
        $claims = json_decode(base64_decode(strtr(explode('.', $anonymous)[1], '-_', '+/')), true, flags: JSON_THROW_ON_ERROR);
        $this->assertArrayNotHasKey('profile_image', json_decode($claims['metadata'], true, flags: JSON_THROW_ON_ERROR));

        DB::table('room_join_requests')->update(['is_anonymous' => false]);
        $this->postJson($url, ['room_id' => $room->room_id, 'display_name' => 'Rumuz'])
            ->assertOk()->assertJsonPath('display_name', 'Deniz')->assertJsonPath('is_anonymous', false);
    }
    public function test_only_authenticated_admin_can_run_web_seed_and_get_is_read_only(): void
    {
        $this->get('/tools/demo-live-room')->assertRedirect();
        $user = User::find(1); $user->role='user';
        $this->actingAs($user)->post('/tools/demo-live-room', ['owner_id'=>1])->assertForbidden();
        $user->role='admin';
        $this->actingAs($user)->get('/tools/demo-live-room')->assertOk();
        $this->assertSame(0, Room::count());
        $this->actingAs($user)->post('/tools/demo-live-room', ['owner_id'=>1])->assertOk();
        $this->assertSame(1, Room::count());
    }
}
