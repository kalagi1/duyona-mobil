<?php

use App\Models\User;
use Database\Seeders\DemoLiveRoomSeeder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Included by web.php: session authentication and CSRF protection stay enabled.
Route::middleware(['auth', 'throttle:10,1'])->group(function () {
    Route::get('/tools/demo-live-room', function (Request $request) {
        abort_unless($request->user()->role === 'admin', 403);
        return response()->view('tools.demo-live-room')->header('Cache-Control', 'no-store');
    })->name('demo-live-room.form');

    Route::post('/tools/demo-live-room', function (Request $request) {
        abort_unless($request->user()->role === 'admin', 403);
        $data = $request->validate(['owner_id' => ['required', 'integer', 'exists:users,id']]);
        $owner = User::findOrFail($data['owner_id']);
        abort_if($owner->is_banned || $owner->is_suspended, 422, 'Bu hesap oda sahibi olamaz.');
        $seeder = app(DemoLiveRoomSeeder::class);
        $seeder->run((int) $owner->id);
        return response()->view('tools.demo-live-room', ['room' => $seeder->room])
            ->header('Cache-Control', 'no-store');
    })->name('demo-live-room.run');
});
