<?php
namespace Tests\Feature;

use Tests\TestCase;
use App\Models\{Room, User};
use App\Http\Controllers\Api\RoomController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Http\Request;

class PlannedRoomLifecycleTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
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
    }

    private function room(array $overrides = []): Room
    {
        return Room::forceCreate(array_merge([
            'room_id' => (string) \Illuminate\Support\Str::uuid(), 'room_title' => 'Planlı sohbet',
            'user_id' => 1, 'room_mode' => 'planned', 'scheduled_at' => now()->addDay(),
            'created_at' => now()->subDay(), 'tags' => [],
        ], $overrides));
    }

    private function request(array $query = []): Request
    {
        $request = Request::create('/api/rooms', 'GET', $query);
        $user = new User(); $user->id = 1;
        $request->setUserResolver(fn () => $user);
        return $request;
    }

    public function test_cron_does_not_close_unstarted_planned_rooms_or_rooms_with_unknown_presence(): void
    {
        $future = $this->room();
        $overdue = $this->room(['scheduled_at' => now()->subHour()]);
        $live = $this->room(['room_mode' => 'now', 'scheduled_at' => null]);
        $this->artisan('rooms:close-stale')->assertSuccessful();
        foreach ([$future, $overdue, $live] as $room) {
            $this->assertFalse($room->fresh()->is_ended);
            $this->assertNull($room->fresh()->owner_left_at);
        }
    }

    public function test_listing_preserves_planned_room_with_stale_absence_marker(): void
    {
        $room = $this->room(['owner_left_at' => now()->subHour()]);
        $response = app(RoomController::class)->index($this->request(['include_counts' => 1]));
        $this->assertSame($room->room_id, $response->getData(true)[0]['room_id'] ?? null);
        $this->assertFalse($room->fresh()->is_ended);
    }

    public function test_started_planned_room_is_in_live_list_and_returns_start_marker(): void
    {
        $room = $this->room(['scheduled_at' => now()->subMinute(), 'join_window_opened_at' => now()->subMinute()]);
        \Illuminate\Support\Facades\Cache::put('room_count:'.$room->room_id, 2);
        $response = app(RoomController::class)->index($this->request(['status' => 'live', 'include_counts' => 1]));
        $data = $response->getData(true);
        $this->assertSame($room->room_id, $data[0]['room_id'] ?? null);
        $this->assertNotNull($data[0]['join_window_opened_at']);
    }

    public function test_detail_does_not_end_unstarted_room_with_stale_absence_marker(): void
    {
        $room = $this->room(['scheduled_at' => now()->subHour(), 'owner_left_at' => now()->subHour()]);
        app(RoomController::class)->show($this->request(), $room->room_id);
        $this->assertFalse($room->fresh()->is_ended);
    }

    public function test_own_planned_list_excludes_other_owners_and_ended_rooms(): void
    {
        $room = $this->room();
        $this->room(['user_id' => 2]);
        $this->room(['is_ended' => true]);
        $data = app(RoomController::class)->plannedMine($this->request())->getData(true);
        $this->assertCount(1, $data);
        $this->assertSame($room->room_id, $data[0]['room_id']);
    }
    public function test_reservation_counts_match_across_lists_and_detail_and_refresh_cached_list(): void
    {
        Schema::create('room_reminders', function (Blueprint $t) {
            $t->id(); $t->integer('room_id'); $t->integer('user_id');
            $t->timestamps(); $t->unique(['room_id', 'user_id']);
        });
        $room = $this->room(['max_participants' => 2]);
        $controller = app(RoomController::class);
        $request = $this->request(['include_counts' => 1]);
        $empty = $controller->index($request)->getData(true)[0];
        $this->assertSame(0, $empty['reserved_count']);
        $this->assertFalse($empty['my_reservation']);
        foreach ([1, 2] as $id) {
            \App\Models\RoomReminder::create(['room_id' => $room->id, 'user_id' => $id]);
        }
        // The first request primed the room cache; counts must still update now.
        $list = $controller->index($request)->getData(true)[0];
        $detail = $controller->show($request, $room->room_id)->getData(true);
        $owned = $controller->plannedMine($request)->getData(true)[0];
        foreach ([$list, $detail, $owned] as $data) $this->assertSame(2, $data['reserved_count']);
        foreach ([$list, $detail] as $data) {
            $this->assertTrue($data['my_reservation']);
            $this->assertTrue($data['is_full']);
        }
        \App\Models\RoomReminder::where('user_id', 1)->delete();
        $data = $controller->index($request)->getData(true)[0];
        $this->assertSame(1, $data['reserved_count']);
        $this->assertFalse($data['my_reservation']);
        $this->assertFalse($data['is_full']);
        $room->update(['max_participants' => null]);
        $this->assertFalse($controller->show($request, $room->room_id)->getData(true)['is_full']);
    }

}
