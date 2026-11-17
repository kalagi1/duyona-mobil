<?php
namespace Tests\Feature;

use Tests\TestCase;
use App\Models\{Room, RoomJoinRequest, User, UserNotification};
use App\Http\Controllers\Api\{NotificationController, RoomController};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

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

    public function test_approved_request_status_preserves_anonymity_and_reports_when_the_room_closes(): void
    {
        (require database_path('migrations/2026_03_29_150000_create_room_join_requests_table.php'))->up();
        \Illuminate\Support\Facades\DB::table('users')->insert(['id' => 2, 'name' => 'Katılımcı']);
        $room = $this->room(['room_mode' => 'now', 'scheduled_at' => null]);
        $joinRequest = RoomJoinRequest::create([
            'room_id' => $room->id,
            'requester_id' => 2,
            'status' => 'approved',
            'is_anonymous' => true,
        ]);
        $request = $this->request(['request_id' => $joinRequest->id]);
        $request->setUserResolver(fn () => User::findOrFail(2));
        $controller = app(RoomController::class);

        $open = $controller->joinRequestStatus($request, $room->room_id)->getData(true);
        $this->assertSame($joinRequest->id, $open['id']);
        $this->assertSame('approved', $open['status']);
        $this->assertTrue($open['is_anonymous']);
        $this->assertFalse($open['room_is_ended']);

        $room->update(['is_ended' => true]);
        $closed = $controller->joinRequestStatus($request, $room->room_id)->getData(true);
        $this->assertTrue($closed['room_is_ended']);
    }

    public function test_named_join_returns_pending_before_sending_external_notifications(): void
    {
        (require database_path('migrations/2026_03_29_150000_create_room_join_requests_table.php'))->up();
        (require database_path('migrations/2026_02_07_000004_create_user_notifications_table.php'))->up();
        \Illuminate\Support\Facades\Http::fake();
        \Illuminate\Support\Facades\DB::table('users')->insert(['id' => 1, 'name' => 'Yönetici']);
        \Illuminate\Support\Facades\DB::table('users')->insert(['id' => 2, 'name' => 'Deniz']);
        $room = $this->room(['room_mode' => 'now', 'scheduled_at' => null]);
        $request = Request::create('/api/rooms/'.$room->room_id.'/join-request', 'POST', ['is_anonymous' => 0]);
        $request->setUserResolver(fn () => User::findOrFail(2));
        $controller = app(RoomController::class);

        $response = $controller->requestJoin($request, $room->room_id);
        $this->assertSame(202, $response->getStatusCode());
        $data = $response->getData(true);
        $this->assertSame('pending', $data['status']);
        $this->assertDatabaseHas('room_join_requests', ['id' => $data['request_id'], 'requester_id' => 2, 'is_anonymous' => false]);
        $this->assertDatabaseCount('user_notifications', 1);
        $this->assertCount(2, defer());
        \Illuminate\Support\Facades\Http::assertNothingSent();

        $managerRequests = $controller->joinRequests($this->request(), $room->room_id)->getData(true);
        $this->assertSame($data['request_id'], $managerRequests['data'][0]['id']);
        $this->assertFalse($managerRequests['data'][0]['is_anonymous']);
        $this->assertFalse(UserNotification::firstOrFail()->data['is_anonymous']);

        $request->merge(['is_anonymous' => 1]);
        $this->assertSame(202, $controller->requestJoin($request, $room->room_id)->getStatusCode());
        $this->assertTrue(UserNotification::latest('id')->firstOrFail()->data['is_anonymous']);
    }

    public function test_approving_a_join_request_leaves_no_notification_and_hides_legacy_approvals(): void
    {
        (require database_path('migrations/2026_03_29_150000_create_room_join_requests_table.php'))->up();
        (require database_path('migrations/2026_02_07_000004_create_user_notifications_table.php'))->up();
        \Illuminate\Support\Facades\Http::fake();
        \Illuminate\Support\Facades\DB::table('users')->insert(['id' => 2, 'name' => 'Katılımcı']);
        $room = $this->room();
        $joinRequest = RoomJoinRequest::create(['room_id' => $room->id, 'requester_id' => 2]);
        $result = app(RoomController::class)->approveJoinRequest($this->request(), $room->room_id, $joinRequest);
        $this->assertSame('approved', $result->getData(true)['status']);
        $this->assertSame('approved', $joinRequest->fresh()->status);
        $this->assertDatabaseCount('user_notifications', 0);

        foreach (['room_started', 'room_join_request_approved'] as $type) {
            UserNotification::create(['user_id' => 2, 'title' => 'Oda bildirimi', 'data' => ['type' => $type]]);
        }
        $request = $this->request();
        $request->setUserResolver(fn () => User::findOrFail(2));
        $controller = app(NotificationController::class);
        $notifications = $controller->index($request)->getData(true);
        $this->assertSame(['room_started'], array_column(array_column($notifications, 'data'), 'type'));
        $this->assertSame(1, $controller->unreadCount($request)->getData(true)['unread_count']);
    }

    public function test_listing_preserves_planned_room_with_stale_absence_marker(): void
    {
        $room = $this->room(['owner_left_at' => now()->subHour()]);
        $response = app(RoomController::class)->index($this->request(['include_counts' => 1]));
        $this->assertSame($room->room_id, $response->getData(true)[0]['room_id'] ?? null);
        $this->assertFalse($room->fresh()->is_ended);
    }

    public function test_room_list_exposes_the_saved_gallery_cover_and_preset(): void
    {
        (require database_path('migrations/2026_03_28_140000_create_room_category_reminder_preferences_table.php'))->up();
        $disk = Storage::fake('public');
        $controller = app(RoomController::class);
        $create = function (int $ownerId, array $cover) use ($controller) {
            $request = Request::create('/api/rooms', 'POST', [
                'room_title' => 'Kapaklı sohbet',
                'description' => 'Planlı sohbet',
                'category_id' => 1,
                'room_mode' => 'planned',
                'scheduled_at' => now()->addDay()->toISOString(),
                'allow_mic' => true,
                'allow_questions' => true,
                'allow_donation' => false,
                ...$cover,
            ]);
            $user = new User();
            $user->id = $ownerId;
            $user->role = 'admin';
            $request->setUserResolver(fn () => $user);
            return $controller->store($request)->getData(true);
        };

        try {
            $create(1, ['room_cover_base64' => 'invalid']);
            $this->fail('An invalid cover should prevent room creation.');
        } catch (ValidationException $error) {
            $this->assertArrayHasKey('room_cover', $error->errors());
        }
        $this->assertDatabaseCount('rooms', 0);

        $encodedPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
        $gallery = $create(1, ['room_cover_base64' => 'data:image/png;base64,'.$encodedPng]);
        $preset = $create(2, ['cover_preset' => 'sahil']);
        $this->assertStringStartsWith('storage/room_covers/', $gallery['room_cover']);
        $path = substr($gallery['room_cover'], strlen('storage/'));
        $this->assertSame(base64_decode($encodedPng), $disk->get($path));

        $response = $controller->index($this->request())->getData(true);
        $covers = array_column($response, 'room_cover', 'room_id');
        $this->assertSame($gallery['room_cover'], $covers[$gallery['room_id']]);
        $this->assertSame('preset:sahil', $covers[$preset['room_id']]);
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

    public function test_ending_a_room_does_not_send_a_rating_notification(): void
    {
        Schema::create('room_reminders', function (Blueprint $table) {
            $table->id();
            $table->integer('room_id');
            $table->integer('user_id');
        });
        Schema::create('room_join_requests', function (Blueprint $table) {
            $table->id();
            $table->integer('room_id');
            $table->integer('requester_id');
            $table->string('status');
        });

        $room = $this->room(['join_window_opened_at' => now()->subHour()]);
        \Illuminate\Support\Facades\DB::table('room_reminders')->insert(['room_id' => $room->id, 'user_id' => 2]);
        \Illuminate\Support\Facades\DB::table('room_join_requests')->insert([
            'room_id' => $room->id, 'requester_id' => 3, 'status' => 'approved',
        ]);
        $this->mock(\App\Services\ExpoPushService::class)->shouldNotReceive('createNotification');

        $response = app(RoomController::class)->endRoom($this->request(), $room->room_id);

        $this->assertSame(['status' => 'ok'], $response->getData(true));
        $this->assertTrue($room->fresh()->is_ended);
        $this->assertSame('ended_by_owner', $room->fresh()->ended_reason);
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
