<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Models\PostSave;
use App\Models\User;
use App\Models\UserBlock;
use App\Models\UserFollow;
use App\Models\UserNotification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\ExpoPushService;

class UserFollowController extends Controller
{
    private function blockedUserIdsForViewer(int $userId)
    {
        $blockedByViewer = UserBlock::query()
            ->where('blocker_id', $userId)
            ->pluck('blocked_user_id');

        $blockingViewer = UserBlock::query()
            ->where('blocked_user_id', $userId)
            ->pluck('blocker_id');

        return $blockedByViewer
            ->merge($blockingViewer)
            ->filter()
            ->unique()
            ->values();
    }

    public function search(Request $request)
    {
        $viewer = $request->user();
        $data = $request->validate([
            'q' => 'required|string|max:255',
        ]);

        $term = trim($data['q']);
        if ($term === '') {
            return response()->json([]);
        }

        $items = User::query()
            ->where('id', '!=', $viewer->id)
            ->where(function ($query) use ($term) {
                $query
                    ->where('name', 'like', '%' . $term . '%')
                    ->orWhere('username', 'like', '%' . $term . '%');
            })
            ->select(['id', 'name', 'username', 'role', 'profile_image', 'avatar_url'])
            ->orderBy('name')
            ->limit(20)
            ->get()
            ->map(function (User $user) {
                return [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'role' => $user->role,
                    'profile_image' => $this->normalizeStoredPath($user->profile_image),
                    'avatar_url' => $this->normalizeStoredPath($user->avatar_url),
                ];
            })
            ->values();

        return response()->json($items);
    }

    public function showProfile(Request $request, User $user)
    {
        $viewer = $request->user();

        return response()->json($this->buildProfilePayload($viewer, $user));
    }

    public function posts(Request $request, User $user)
    {
        $viewer = $request->user();
        $canViewPosts = $this->canViewPosts($viewer, $user);
        $blockedUserIds = $this->blockedUserIdsForViewer((int) $viewer->id);

        if (!$canViewPosts) {
            return response()->json([
                'items' => [],
                'locked' => true,
                'message' => 'Bu hesap gizli. Gönderileri görmek için takip isteği gönderin.',
            ]);
        }

        $postsQuery = Post::query()
            ->visibleTo((int) $viewer->id)
            ->where(function ($q) use ($user) {
                $q->where('user_id', $user->id)->orWhere(fn ($p) => $p->repostable()->whereHas('reposts', fn ($r) => $r->where('user_id', $user->id)));
            })
            ->where('is_archived', false)
            ->when($blockedUserIds->isNotEmpty(), function ($query) use ($blockedUserIds) {
                $query->whereNotIn('user_id', $blockedUserIds);
            })
            ->where(function ($query) {
                $query
                    ->whereNull('tags')
                    ->orWhereJsonDoesntContain('tags', Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST);
            })
            ->whereNotIn('id', function ($query) use ($viewer) {
                $query
                    ->select('post_id')
                    ->from('post_hides')
                    ->where('user_id', $viewer->id);
            })
            ->with(['user:id,name,username,profile_image,avatar_url,role,is_private_account,is_premium,premium_until', 'media'])
            ->withCount(['likes', 'comments', 'saves'])
            ;
        app(\App\Services\PostRepostService::class)->enrich($postsQuery, (int) $viewer->id, collect([$user->id]));
        $posts = $postsQuery->latest()->get();

        $savedIds = PostSave::query()
            ->where('user_id', $viewer->id)
            ->pluck('post_id')
            ->flip();

        $likedIds = \App\Models\PostLike::query()
            ->where('user_id', $viewer->id)
            ->pluck('post_id')
            ->flip();

        return response()->json([
            'items' => $posts->map(function ($post) use ($savedIds, $likedIds) {
                $postArr = array_merge($post->toArray(), app(\App\Services\PostRepostService::class)->metadata($post));
                unset($postArr['reposts']);
                $postArr['saves_count'] = (int) $post->saves_count;
                $postArr['saved_by_me'] = isset($savedIds[$post->id]);
                $postArr['liked_by_me'] = isset($likedIds[$post->id]);
                $postArr['likes_count'] = $post->likes_count ?? 0;
                $postArr['comments_count'] = $post->comments_count ?? 0;
                if ((bool) ($postArr['is_anonymous'] ?? false)) {
                    $postArr['anonymous'] = true;
                    $postArr['user'] = array_merge($postArr['user'] ?? [], [
                        'id' => null,
                        'name' => 'Anonim',
                        'username' => 'anonim',
                        'profile_image' => null,
                        'avatar_url' => null,
                    ]);
                }
                return $postArr;
            })->values(),
            'locked' => false,
        ]);
    }

    public function toggleFollow(Request $request, User $user)
    {
        $viewer = $request->user();

        if ($viewer->id === $user->id) {
            return response()->json(['message' => 'Kendi hesabınızı takip edemezsiniz.'], 422);
        }

        $existing = UserFollow::query()
            ->where('follower_id', $viewer->id)
            ->where('followed_id', $user->id)
            ->first();

        if (!$existing) {
            if ($user->is_private_account) {
                $follow = UserFollow::create([
                    'follower_id' => $viewer->id,
                    'followed_id' => $user->id,
                    'status' => 'pending',
                ]);
                $this->createNotification(
                    $user->id,
                    'Yeni takip isteği',
                    $viewer->name . ' size takip isteği gönderdi.',
                    [
                        'type' => 'follow_request',
                        'follower_id' => $viewer->id,
                        'follow_id' => $follow->id,
                    ]
                );
            } else {
                $follow = UserFollow::create([
                    'follower_id' => $viewer->id,
                    'followed_id' => $user->id,
                    'status' => 'accepted',
                ]);
                $this->createNotification(
                    $user->id,
                    'Yeni takipçi',
                    $viewer->name . ' sizi takip etti.',
                    [
                        'type' => 'follow_accepted',
                        'follower_id' => $viewer->id,
                        'follow_id' => $follow->id,
                    ]
                );
            }
        } else {
            if ($existing->status === 'accepted' || $existing->status === 'pending') {
                $existing->delete();
            } elseif ($existing->status === 'rejected') {
                $nextStatus = $user->is_private_account ? 'pending' : 'accepted';
                $existing->update(['status' => $nextStatus]);

                if ($nextStatus === 'pending') {
                    $this->createNotification(
                        $user->id,
                        'Yeni takip isteği',
                        $viewer->name . ' size tekrar takip isteği gönderdi.',
                        [
                            'type' => 'follow_request',
                            'follower_id' => $viewer->id,
                            'follow_id' => $existing->id,
                        ]
                    );
                } else {
                    $this->createNotification(
                        $user->id,
                        'Yeni takipçi',
                        $viewer->name . ' sizi takip etti.',
                        [
                            'type' => 'follow_accepted',
                            'follower_id' => $viewer->id,
                            'follow_id' => $existing->id,
                        ]
                    );
                }
            }
        }

        $user->refresh();

        return response()->json($this->buildProfilePayload($viewer, $user));
    }

    public function incomingRequests(Request $request)
    {
        $user = $request->user();

        $items = UserFollow::query()
            ->where('followed_id', $user->id)
            ->where('status', 'pending')
            ->with('follower:id,name,username,profile_image,avatar_url')
            ->orderByDesc('created_at')
            ->get();

        return response()->json($items);
    }

    public function followers(Request $request, User $user)
    {
        $viewer = $request->user();
        $canView = $viewer->id === $user->id || !$user->is_private_account || UserFollow::query()
            ->where('follower_id', $viewer->id)
            ->where('followed_id', $user->id)
            ->where('status', 'accepted')
            ->exists();

        if (!$canView) {
            return response()->json(['message' => 'Bu listeyi görüntüleme yetkiniz yok.'], 403);
        }

        $items = UserFollow::query()
            ->where('followed_id', $user->id)
            ->where('status', 'accepted')
            ->with('follower:id,name,username,profile_image,avatar_url,role')
            ->orderByDesc('created_at')
            ->get()
            ->map(function (UserFollow $follow) {
                $u = $follow->follower;
                return [
                    'id' => $u?->id,
                    'name' => $u?->name,
                    'username' => $u?->username,
                    'role' => $u?->role,
                    'profile_image' => $this->normalizeStoredPath($u?->profile_image),
                    'avatar_url' => $this->normalizeStoredPath($u?->avatar_url),
                    'follow_relation_id' => $follow->id,
                ];
            })
            ->values();

        return response()->json($items);
    }

    public function following(Request $request, User $user)
    {
        $viewer = $request->user();
        $canView = $viewer->id === $user->id || !$user->is_private_account || UserFollow::query()
            ->where('follower_id', $viewer->id)
            ->where('followed_id', $user->id)
            ->where('status', 'accepted')
            ->exists();

        if (!$canView) {
            return response()->json(['message' => 'Bu listeyi görüntüleme yetkiniz yok.'], 403);
        }

        $items = UserFollow::query()
            ->where('follower_id', $user->id)
            ->where('status', 'accepted')
            ->with('followed:id,name,username,profile_image,avatar_url,role')
            ->orderByDesc('created_at')
            ->get()
            ->map(function (UserFollow $follow) {
                $u = $follow->followed;
                return [
                    'id' => $u?->id,
                    'name' => $u?->name,
                    'username' => $u?->username,
                    'role' => $u?->role,
                    'profile_image' => $this->normalizeStoredPath($u?->profile_image),
                    'avatar_url' => $this->normalizeStoredPath($u?->avatar_url),
                    'follow_relation_id' => $follow->id,
                ];
            })
            ->values();

        return response()->json($items);
    }

    public function acceptRequest(Request $request, UserFollow $follow)
    {
        $user = $request->user();

        if ((int) $follow->followed_id !== (int) $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($follow->status !== 'pending') {
            return response()->json(['message' => 'Takip isteği beklemede değil.'], 422);
        }

        DB::transaction(function () use ($follow, $user) {
            $follow->update(['status' => 'accepted']);

            $this->createNotification(
                (int) $follow->follower_id,
                'Takip isteğin kabul edildi',
                $user->name . ' takip isteğini kabul etti.',
                [
                    'type' => 'follow_request_accepted',
                    'followed_id' => (int) $user->id,
                    'follow_id' => (int) $follow->id,
                ]
            );
        });

        return response()->json(['status' => 'accepted']);
    }

    public function rejectRequest(Request $request, UserFollow $follow)
    {
        $user = $request->user();

        if ((int) $follow->followed_id !== (int) $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($follow->status !== 'pending') {
            return response()->json(['message' => 'Takip isteği beklemede değil.'], 422);
        }

        DB::transaction(function () use ($follow, $user) {
            $follow->update(['status' => 'rejected']);

            $this->createNotification(
                (int) $follow->follower_id,
                'Takip isteğin reddedildi',
                $user->name . ' takip isteğini reddetti.',
                [
                    'type' => 'follow_request_rejected',
                    'followed_id' => (int) $user->id,
                    'follow_id' => (int) $follow->id,
                ]
            );
        });

        return response()->json(['status' => 'rejected']);
    }

    public function removeFollower(Request $request, User $user, User $follower)
    {
        if ($request->user()->id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        UserFollow::query()
            ->where('follower_id', $follower->id)
            ->where('followed_id', $user->id)
            ->where('status', 'accepted')
            ->delete();

        return response()->json(['status' => 'removed']);
    }

    public function unfollow(Request $request, User $user, User $following)
    {
        if ($request->user()->id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        UserFollow::query()
            ->where('follower_id', $user->id)
            ->where('followed_id', $following->id)
            ->where('status', 'accepted')
            ->delete();

        return response()->json(['status' => 'unfollowed']);
    }

    private function canViewPosts(User $viewer, User $target): bool
    {
        if ($viewer->id === $target->id) {
            return true;
        }

        if (!$target->is_private_account) {
            return true;
        }

        return UserFollow::query()
            ->where('follower_id', $viewer->id)
            ->where('followed_id', $target->id)
            ->where('status', 'accepted')
            ->exists();
    }

    private function buildProfilePayload(User $viewer, User $target): array
    {
        $follow = UserFollow::query()
            ->where('follower_id', $viewer->id)
            ->where('followed_id', $target->id)
            ->first();

        $followStatus = 'none';
        if ($viewer->id === $target->id) {
            $followStatus = 'self';
        } elseif ($follow) {
            $followStatus = $follow->status === 'accepted' ? 'following' : ($follow->status === 'pending' ? 'requested' : 'none');
        }

        $followersCount = UserFollow::query()
            ->where('followed_id', $target->id)
            ->where('status', 'accepted')
            ->count();

        $followingCount = UserFollow::query()
            ->where('follower_id', $target->id)
            ->where('status', 'accepted')
            ->count();

        $postsCount = Post::query()
            ->where('user_id', $target->id)
            ->count();

        return [
            'id' => $target->id,
            'name' => $target->name,
            'full_name' => $target->name,
            'username' => $target->username,
            'role' => $target->role,
            'bio' => $target->bio,
            'avatar_url' => $this->normalizeStoredPath($target->avatar_url),
            'profile_image' => $this->normalizeStoredPath($target->profile_image),
            'cover_image' => $this->normalizeStoredPath($target->cover_image),
            'is_private_account' => (bool) $target->is_private_account,
            'is_premium' => (bool) $target->is_premium && (!$target->premium_until || $target->premium_until->isFuture()),
            'has_premium_badge' => (bool) $target->is_premium,
            'premium_until' => $target->premium_until?->toISOString(),
            'is_own_profile' => $viewer->id === $target->id,
            'follow_status' => $followStatus,
            'can_view_posts' => $this->canViewPosts($viewer, $target),
            'stats' => [
                'posts' => $postsCount,
                'followers' => $followersCount,
                'following' => $followingCount,
            ],
        ];
    }

    private function createNotification(int $userId, string $title, string $body, array $data = []): void
    {
        app(ExpoPushService::class)->createNotification($userId, $title, $body, $data);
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
