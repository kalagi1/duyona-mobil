<?php
namespace Tests\Feature;

use App\Models\{Room, User};
use Database\Seeders\DemoLiveRoomSeeder;
use App\Http\Controllers\Api\{RoomController, LivekitTokenController};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, DB};
use Illuminate\Http\Request;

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
        Schema::create('room_categories', function (Blueprint $t) { $t->id(); $t->string('title'); });
        Schema::create('users', function (Blueprint $t) {
            $t->id();
            foreach (['name','username','avatar_url','profile_image','role'] as $name) $t->string($name)->nullable();
            $t->softDeletes();
        });
        Schema::table('room_categories', fn (Blueprint $t) => $t->timestamps());
        Schema::table('users', function (Blueprint $t) {
            $t->boolean('is_banned')->default(false); $t->boolean('is_suspended')->default(false);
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
