<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class FavoriteRoomManagerController extends Controller
{
    private function managers()
    {
        // Match RoomController::canCreateRoom, excluding banned/suspended accounts.
        return User::query()->where('is_banned', false)
            ->where(fn ($q) => $q->where('is_suspended', false)->orWhere(fn ($q) => $q->whereNotNull('suspended_until')->where('suspended_until', '<=', now())))
            ->where(function ($q) {
                $q->where('role', 'admin')->orWhere(function ($q) {
                    $q->where('is_room_manager_candidate', true)->whereExists(function ($q) {
                        $q->selectRaw('1')->from('certificates')->join('courses', 'courses.id', '=', 'certificates.course_id')
                            ->whereColumn('certificates.user_id', 'users.id')->where('courses.is_room_training', true);
                    });
                });
            });
    }

    public function index(Request $request)
    {
        $query = $this->managers();
        if ($request->boolean('favorites_only')) {
            $query->whereExists(fn ($q) => $q->selectRaw('1')->from('favorite_room_managers')->whereColumn('manager_id', 'users.id')->where('favorite_room_managers.user_id', $request->user()->id));
        }
        $page = $query->select(['id', 'name', 'username', 'role', 'profile_image', 'avatar_url'])
            ->selectSub(DB::table('favorite_room_managers')->selectRaw('1')->where('user_id', $request->user()->id)->whereColumn('manager_id', 'users.id')->limit(1), 'is_favorite')
            ->orderBy('name')->orderBy('id')->paginate(50);

        return response()->json(['items' => $page->getCollection()->map(fn ($user) => array_merge($user->toArray(), ['is_favorite' => (bool) $user->is_favorite]))->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'account_id' => $request->user()->id]]);
    }

    public function store(Request $request, int $manager)
    {
        abort_unless($this->managers()->whereKey($manager)->exists(), 404, 'Aktif masa yöneticisi bulunamadı.');
        DB::table('favorite_room_managers')->insertOrIgnore(['user_id' => $request->user()->id, 'manager_id' => $manager, 'created_at' => now(), 'updated_at' => now()]);

        return response()->json(['manager_id' => $manager, 'is_favorite' => true, 'account_id' => $request->user()->id]);
    }

    public function destroy(Request $request, int $manager)
    {
        DB::table('favorite_room_managers')->where('user_id', $request->user()->id)->where('manager_id', $manager)->delete();

        return response()->json(['manager_id' => $manager, 'is_favorite' => false, 'account_id' => $request->user()->id]);
    }
}
