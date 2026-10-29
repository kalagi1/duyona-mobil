<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserBlock;
use App\Models\UserFollow;
use Illuminate\Http\Request;

class UserBlockController extends Controller
{
    public function index(Request $request)
    {
        $items = UserBlock::query()
            ->where('blocker_id', $request->user()->id)
            ->with('blockedUser:id,name,username,profile_image,avatar_url,role')
            ->latest()
            ->get()
            ->map(function (UserBlock $block) {
                $user = $block->blockedUser;

                return [
                    'id' => $user?->id,
                    'name' => $user?->name,
                    'username' => $user?->username,
                    'role' => $user?->role,
                    'profile_image' => $this->normalizeStoredPath($user?->profile_image),
                    'avatar_url' => $this->normalizeStoredPath($user?->avatar_url),
                    'blocked_at' => optional($block->created_at)?->toISOString(),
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
            return response()->json(['message' => 'Kendinizi engelleyemezsiniz.'], 422);
        }

        UserBlock::query()->firstOrCreate([
            'blocker_id' => $viewer->id,
            'blocked_user_id' => $user->id,
        ]);

        UserFollow::query()
            ->where(function ($query) use ($viewer, $user) {
                $query
                    ->where('follower_id', $viewer->id)
                    ->where('followed_id', $user->id);
            })
            ->orWhere(function ($query) use ($viewer, $user) {
                $query
                    ->where('follower_id', $user->id)
                    ->where('followed_id', $viewer->id);
            })
            ->delete();

        return response()->json(['status' => 'blocked']);
    }

    public function destroy(Request $request, User $user)
    {
        UserBlock::query()
            ->where('blocker_id', $request->user()->id)
            ->where('blocked_user_id', $user->id)
            ->delete();

        return response()->json(['status' => 'unblocked']);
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
