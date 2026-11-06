<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Room;
use App\Models\RoomManagerWarning;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class RoomManagerWarningController extends Controller
{
    public function store(Request $request)
    {
        $data = $request->validate([
            'room_id' => 'nullable',
            'room_title' => 'nullable|string|max:255',
            'manager_user_id' => 'nullable',
            'manager_username' => 'nullable|string|max:255',
            'manager_name' => 'nullable|string|max:255',
            'description' => 'required|string|max:4000',
            'reason' => 'nullable|string|max:4000',
            'type' => 'nullable|string|max:100',
            'category' => 'nullable|string|max:100',
            'source' => 'nullable|string|max:100',
        ]);

        $managerUserId = $this->normalizeNullableInt($data['manager_user_id'] ?? null);
        $roomId = $this->normalizeNullableInt($data['room_id'] ?? null);
        $room = $roomId ? Room::query()->with('user:id,name,username')->find($roomId) : null;
        $manager = $managerUserId ? User::query()->select('id', 'name', 'username')->find($managerUserId) : null;

        if (!$manager && $room?->user) {
            $manager = $room->user;
            $managerUserId = $room->user->id;
        }

        $warning = RoomManagerWarning::create([
            'reporter_id' => $request->user()?->id,
            'manager_user_id' => $managerUserId,
            'room_id' => $roomId,
            'room_title' => $data['room_title'] ?? $room?->title ?? $room?->room_title,
            'manager_username' => $data['manager_username'] ?? $manager?->username,
            'manager_name' => $data['manager_name'] ?? $manager?->name,
            'description' => $data['description'],
            'reason' => $data['reason'] ?? $data['description'],
            'type' => $data['type'] ?? 'red_list_warning',
            'category' => $data['category'] ?? 'red_list_warning',
            'source' => $data['source'] ?? 'live_room_manager',
            'status' => 'open',
        ]);

        return response()->json([
            'status' => 'ok',
            'warning' => $this->serializeWarning($warning->load([
                'reporter:id,name,username,profile_image,avatar_url,email,phone,role',
                'manager:id,name,username,profile_image,avatar_url,email,phone,role,city,bio',
                'room:id,title',
            ]), true),
        ]);
    }

    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $warnings = RoomManagerWarning::query()
            ->with([
                'reporter:id,name,username,profile_image,avatar_url,email,phone,role',
                'manager:id,name,username,profile_image,avatar_url,email,phone,role,city,bio',
                'room:id,title',
                'resolver:id,name,username',
            ])
            ->orderByRaw("CASE WHEN status = 'open' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (RoomManagerWarning $warning) => $this->serializeWarning($warning));

        return response()->json($warnings->values());
    }

    public function show(Request $request, RoomManagerWarning $roomManagerWarning)
    {
        $this->ensureAdmin($request);

        $roomManagerWarning->load([
            'reporter:id,name,username,profile_image,avatar_url,email,phone,role,city,bio,created_at',
            'manager:id,name,username,profile_image,avatar_url,email,phone,role,city,bio,is_banned,banned_at,ban_reason,created_at',
            'room:id,title,user_id,created_at',
            'room.user:id,name,username',
            'resolver:id,name,username',
        ]);

        return response()->json([
            'warning' => $this->serializeWarning($roomManagerWarning, true),
        ]);
    }

    public function resolve(Request $request, RoomManagerWarning $roomManagerWarning)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'note' => 'nullable|string|max:2000',
        ]);

        if ($roomManagerWarning->status !== 'open') {
            return response()->json(['message' => 'Bu kayıt zaten kapatılmış.'], 422);
        }

        $roomManagerWarning->update([
            'status' => 'reviewed',
            'resolved_at' => Carbon::now(),
            'resolved_by' => $request->user()->id,
            'resolution_note' => $data['note'] ?? null,
        ]);

        return response()->json(['status' => 'reviewed']);
    }

    private function serializeWarning(RoomManagerWarning $warning, bool $includeResolution = false): array
    {
        return [
            'id' => $warning->id,
            'status' => $warning->status,
            'description' => $warning->description,
            'reason' => $warning->reason,
            'type' => $warning->type,
            'category' => $warning->category,
            'source' => $warning->source,
            'room_id' => $warning->room_id,
            'room_title' => $warning->room_title ?: $warning->room?->title,
            'manager_user_id' => $warning->manager_user_id,
            'manager_username' => $warning->manager_username ?: $warning->manager?->username,
            'manager_name' => $warning->manager_name ?: $warning->manager?->name,
            'created_at' => $warning->created_at,
            'resolved_at' => $warning->resolved_at,
            'resolution_note' => $includeResolution ? $warning->resolution_note : null,
            'reporter' => [
                'id' => $warning->reporter?->id,
                'name' => $warning->reporter?->name,
                'username' => $warning->reporter?->username,
                'email' => $warning->reporter?->email,
                'phone' => $warning->reporter?->phone,
                'role' => $warning->reporter?->role,
                'profile_image' => $this->normalizeStoragePath($warning->reporter?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($warning->reporter?->avatar_url),
                'city' => $warning->reporter?->city,
                'bio' => $warning->reporter?->bio,
                'created_at' => $warning->reporter?->created_at,
            ],
            'manager' => [
                'id' => $warning->manager?->id,
                'name' => $warning->manager?->name,
                'username' => $warning->manager?->username,
                'email' => $warning->manager?->email,
                'phone' => $warning->manager?->phone,
                'role' => $warning->manager?->role,
                'profile_image' => $this->normalizeStoragePath($warning->manager?->profile_image),
                'avatar_url' => $this->normalizeStoragePath($warning->manager?->avatar_url),
                'city' => $warning->manager?->city,
                'bio' => $warning->manager?->bio,
                'is_banned' => (bool) ($warning->manager?->is_banned),
                'banned_at' => $warning->manager?->banned_at,
                'ban_reason' => $warning->manager?->ban_reason,
                'created_at' => $warning->manager?->created_at,
            ],
            'room' => $warning->room ? [
                'id' => $warning->room->id,
                'title' => $warning->room->title,
                'created_at' => $warning->room->created_at,
                'owner' => [
                    'id' => $warning->room->user?->id,
                    'name' => $warning->room->user?->name,
                    'username' => $warning->room->user?->username,
                ],
            ] : null,
            'resolver' => $includeResolution ? [
                'id' => $warning->resolver?->id,
                'name' => $warning->resolver?->name,
                'username' => $warning->resolver?->username,
            ] : null,
        ];
    }

    private function normalizeStoragePath(?string $path): ?string
    {
        if (!$path) {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        return ltrim($path, '/');
    }

    private function normalizeNullableInt($value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (!is_numeric($value)) {
            return null;
        }

        return (int) $value;
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless($request->user()?->role === 'admin', 403);
    }
}
