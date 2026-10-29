<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CloseFriend;
use App\Models\User;
use Illuminate\Http\Request;

class CloseFriendController extends Controller
{
    public function index(Request $request)
    {
        $items = CloseFriend::query()
            ->where('user_id', $request->user()->id)
            ->with('friend:id,name,username,profile_image,avatar_url,role')
            ->latest()
            ->get()
            ->map(function (CloseFriend $closeFriend) {
                $user = $closeFriend->friend;

                return [
                    'id' => $user?->id,
                    'name' => $user?->name,
                    'username' => $user?->username,
                    'role' => $user?->role,
                    'profile_image' => $this->normalizeStoredPath($user?->profile_image),
                    'avatar_url' => $this->normalizeStoredPath($user?->avatar_url),
                    'added_at' => optional($closeFriend->created_at)?->toISOString(),
                ];
            })
            ->filter(fn ($item) => !empty($item['id']))
            ->values();

        return response()->json($items);
    }

    public function store(Request $request, User $user)
    {
        $viewer = $request->user();

        if ($viewer->id === $user->id) {
            return response()->json(['message' => 'Kendinizi yakın arkadaşlara ekleyemezsiniz.'], 422);
        }

        CloseFriend::query()->firstOrCreate([
            'user_id' => $viewer->id,
            'friend_id' => $user->id,
        ]);

        return response()->json(['status' => 'added']);
    }

    public function destroy(Request $request, User $user)
    {
        CloseFriend::query()
            ->where('user_id', $request->user()->id)
            ->where('friend_id', $user->id)
            ->delete();

        return response()->json(['status' => 'removed']);
    }

    private function normalizeStoredPath(?string $raw): ?string
    {
        if (!$raw) {
            return null;
        }

        if (str_starts_with($raw, 'http://') || str_starts_with($raw, 'https://')) {
            return $raw;
        }

        $cleaned = ltrim($raw, '/');
        if (str_starts_with($cleaned, 'storage/')) {
            return $cleaned;
        }

        return 'storage/' . $cleaned;
    }
}
