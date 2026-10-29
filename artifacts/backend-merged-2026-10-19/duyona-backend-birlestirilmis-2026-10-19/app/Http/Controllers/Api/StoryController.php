<?php

namespace App\Http\Controllers\Api;

use App\Models\CloseFriend;
use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Models\StoryLike;
use App\Models\StoryView;
use App\Models\UserFollow;
use App\Models\UserNotification;
use App\Services\ContentModerationService;
use App\Services\ExpoPushService;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class StoryController extends Controller
{
    private const IMAGE_TARGET_MAX_BYTES = 102400;
    private const IMAGE_MAX_DIMENSION = 1280;

    public function index(Request $request)
    {
        $viewer = $request->user();
        $viewerId = $viewer->id;

        $acceptedFollowingIds = UserFollow::query()
            ->where('follower_id', $viewerId)
            ->where('status', 'accepted')
            ->pluck('followed_id')
            ->values();
        $closeFriendOwnerIds = CloseFriend::query()
            ->where('friend_id', $viewerId)
            ->pluck('user_id')
            ->values();

        $stories = Story::query()
            ->with([
                'user:id,name,username,profile_image,avatar_url,is_private_account',
                'views:id,story_id,user_id',
                'likes:id,story_id,user_id,liked_at',
            ])
            ->withCount(['likes', 'comments'])
            ->where('expires_at', '>', now())
            ->where(function ($q) use ($acceptedFollowingIds, $closeFriendOwnerIds, $viewerId) {
                $q->where('user_id', $viewerId)
                    ->orWhereIn('user_id', $acceptedFollowingIds)
                    ->orWhereIn('user_id', $closeFriendOwnerIds)
                    ->orWhereHas('user', function ($uq) {
                        $uq->where('is_private_account', false);
                    });
            })
            ->where(function ($q) use ($closeFriendOwnerIds, $viewerId) {
                $q->where('user_id', $viewerId)
                    ->orWhere(function ($publicStories) {
                        $publicStories
                            ->where(function ($visibleStories) {
                                $visibleStories->whereNull('close_friends_only')
                                    ->orWhere('close_friends_only', false);
                            })
                            ->where(function ($visibleStories) {
                                $visibleStories->whereNull('audience')
                                    ->orWhere('audience', 'public')
                                    ->orWhere('audience', 'story');
                            });
                    })
                    ->orWhere(function ($closeFriendStories) use ($closeFriendOwnerIds) {
                        $closeFriendStories
                            ->where('close_friends_only', true)
                            ->whereIn('user_id', $closeFriendOwnerIds);
                    });
            })
            ->latest()
            ->get();

        $grouped = $stories
            ->groupBy('user_id')
            ->map(function ($userStories) use ($viewerId) {
                $sortedStories = $userStories
                    ->sortBy('created_at')
                    ->values();

                $items = $sortedStories->map(function ($story) use ($viewerId) {
                    $seen = $story->views->contains('user_id', $viewerId);
                    $likedByMe = $story->likes->contains('user_id', $viewerId);
                    return [
                        'id' => $story->id,
                        'media_path' => $story->media_path,
                        'media_type' => $story->media_type,
                        'caption' => $story->caption,
                        'created_at' => $story->created_at,
                        'expires_at' => $story->expires_at,
                        'seen' => $seen,
                        'audience' => $story->audience ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'visibility' => $story->visibility ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'privacy' => $story->privacy ?: ($story->close_friends_only ? 'close_friends' : 'public'),
                        'close_friends_only' => (bool) $story->close_friends_only,
                        'viewers_count' => $story->views->count(),
                        'likes_count' => (int) ($story->likes_count ?? $story->likes->count()),
                        'comments_count' => (int) ($story->comments_count ?? 0),
                        'liked_by_me' => $likedByMe,
                    ];
                })->values();

                $first = $sortedStories->first();
                $seenAll = $items->every(fn ($item) => $item['seen'] === true);
                $latestAt = optional($sortedStories->last())->created_at;

                return [
                    'user' => [
                        'id' => $first->user->id,
                        'name' => $first->user->name,
                        'username' => $first->user->username,
                        'profile_image' => $first->user->profile_image ? 'storage/' . ltrim($first->user->profile_image, '/') : null,
                        'avatar_url' => $first->user->avatar_url,
                    ],
                    'items' => $items,
                    'seen_all' => $seenAll,
                    'latest_at' => $latestAt,
                ];
            })
            ->sortBy([
                fn ($group) => $group['user']['id'] === $viewerId ? 0 : 1,
                fn ($group) => $group['seen_all'] ? 1 : 0,
                fn ($group) => -strtotime((string) $group['latest_at']),
            ])
            ->values();

        return response()->json($grouped);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'media' => 'required|file|mimes:jpg,jpeg,png,webp,heic,heif,mp4,mov,m4v|max:30720',
            'caption' => 'nullable|string|max:4000',
            'audience' => 'nullable|string|in:public,close_friends,story',
            'visibility' => 'nullable|string|in:public,close_friends,story',
            'privacy' => 'nullable|string|in:public,close_friends,story',
            'close_friends_only' => 'nullable|boolean',
        ]);
        $requestedAudience = (string) (
            $data['audience']
            ?? $data['visibility']
            ?? $data['privacy']
            ?? 'public'
        );
        $moderation = app(ContentModerationService::class)->moderate($data['caption'] ?? null);
        if ($moderation['blocked']) {
            return response()->json([
                'message' => $moderation['reason'],
                'errors' => [
                    'caption' => [$moderation['reason']],
                ],
            ], 422);
        }
        $normalizedAudience = $requestedAudience === 'close_friends' ? 'close_friends' : 'public';
        $closeFriendsOnly = $request->boolean('close_friends_only') || $normalizedAudience === 'close_friends';

        $file = $request->file('media');
        $mime = $file->getMimeType() ?: '';
        $mediaType = str_starts_with($mime, 'video/') ? 'video' : 'image';
        $storedPath = $mediaType === 'image'
            ? $this->storeOptimizedStoryImage($file)
            : $file->store('stories', 'public');

        $path = 'storage/' . ltrim($storedPath, '/');

        $story = Story::create([
            'user_id' => $request->user()->id,
            'media_path' => $path,
            'media_type' => $mediaType,
            'caption' => $data['caption'] ?? null,
            'audience' => $normalizedAudience,
            'visibility' => $normalizedAudience,
            'privacy' => $normalizedAudience,
            'close_friends_only' => $closeFriendsOnly,
            'expires_at' => now()->addHours(24),
        ]);

        return response()->json($story, 201);
    }

    public function viewers(Request $request, Story $story)
    {
        $user = $request->user();
        if ((int) $story->user_id !== (int) $user->id) {
            abort(403, 'Bu story görüntüleyenleri yalnızca sahibi görebilir.');
        }

        $likedMap = StoryLike::query()
            ->where('story_id', $story->id)
            ->get()
            ->keyBy('user_id');

        $viewers = StoryView::query()
            ->with(['user:id,name,username,profile_image,avatar_url'])
            ->where('story_id', $story->id)
            ->latest('viewed_at')
            ->get()
            ->map(function (StoryView $view) use ($likedMap) {
                $viewer = $view->user;

                return [
                    'id' => $view->id,
                    'viewed_at' => $view->viewed_at,
                    'liked' => $likedMap->has($view->user_id),
                    'liked_at' => optional($likedMap->get($view->user_id))->liked_at,
                    'user' => $viewer ? [
                        'id' => $viewer->id,
                        'name' => $viewer->name,
                        'username' => $viewer->username,
                        'profile_image' => $viewer->profile_image ? 'storage/' . ltrim($viewer->profile_image, '/') : null,
                        'avatar_url' => $viewer->avatar_url,
                    ] : null,
                ];
            })
            ->values();

        return response()->json([
            'story_id' => $story->id,
            'count' => $viewers->count(),
            'data' => $viewers,
        ]);
    }

    public function toggleLike(Request $request, Story $story)
    {
        abort_unless($this->canAccessStory((int) $request->user()->id, $story), 403, 'Bu story beğenilemez.');

        $existing = StoryLike::query()
            ->where('story_id', $story->id)
            ->where('user_id', $request->user()->id)
            ->first();

        if ($existing) {
            $existing->delete();

            return response()->json([
                'liked' => false,
                'likes_count' => StoryLike::query()->where('story_id', $story->id)->count(),
            ]);
        }

        StoryLike::query()->create([
            'story_id' => $story->id,
            'user_id' => $request->user()->id,
            'liked_at' => now(),
        ]);

        $actor = $request->user();
        if ((int) $story->user_id !== (int) $actor->id) {
            $storyLikeNotificationData = [
                'type' => 'story_like',
                'story_id' => (int) $story->id,
                'story_user_id' => (int) $story->user_id,
                'actor_id' => (int) $actor->id,
                'actor_name' => (string) ($actor->name ?? 'Bir kullanıcı'),
                'actor_profile_image' => $actor->profile_image
                    ? 'storage/' . ltrim((string) $actor->profile_image, '/')
                    : null,
                'actor_avatar_url' => $actor->avatar_url,
            ];

            UserNotification::query()->create([
                'user_id' => (int) $story->user_id,
                'title' => ($actor->name ?? 'Bir kullanıcı') . ' storyini beğendi',
                'body' => 'Storyine yeni bir beğeni geldi.',
                'data' => $storyLikeNotificationData,
                'is_read' => false,
            ]);

            app(ExpoPushService::class)->sendPushToUser(
                (int) $story->user_id,
                ($actor->name ?? 'Bir kullanıcı') . ' storyini beğendi',
                'Storyine yeni bir beğeni geldi.',
                $storyLikeNotificationData
            );
        }

        return response()->json([
            'liked' => true,
            'likes_count' => StoryLike::query()->where('story_id', $story->id)->count(),
        ]);
    }

    private function storeOptimizedStoryImage(UploadedFile $file): string
    {
        $binary = $file->get();
        if ($binary === false) {
            return $file->store('stories', 'public');
        }

        $source = @imagecreatefromstring($binary);
        if (!$source) {
            return $file->store('stories', 'public');
        }

        $source = $this->applyExifOrientation($source, $file);

        [$targetWidth, $targetHeight] = $this->resolveImageDimensions(imagesx($source), imagesy($source));
        $canvas = imagecreatetruecolor($targetWidth, $targetHeight);

        imagealphablending($canvas, false);
        imagesavealpha($canvas, true);
        $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
        imagefill($canvas, 0, 0, $transparent);

        imagecopyresampled(
            $canvas,
            $source,
            0,
            0,
            0,
            0,
            $targetWidth,
            $targetHeight,
            imagesx($source),
            imagesy($source)
        );

        imagedestroy($source);

        $extension = $this->preferredImageExtension($file);
        $filename = 'stories/' . Str::uuid() . '.' . $extension;
        $encoded = $this->encodeImageToTargetSize($canvas, $extension);

        imagedestroy($canvas);

        if ($encoded === '') {
            return $file->store('stories', 'public');
        }

        Storage::disk('public')->put($filename, $encoded);

        return $filename;
    }

    private function resolveImageDimensions(int $width, int $height): array
    {
        $maxDimension = self::IMAGE_MAX_DIMENSION;
        $largestSide = max($width, $height);

        if ($largestSide <= $maxDimension) {
            return [$width, $height];
        }

        $ratio = $maxDimension / $largestSide;

        return [
            max(1, (int) round($width * $ratio)),
            max(1, (int) round($height * $ratio)),
        ];
    }

    private function preferredImageExtension(UploadedFile $file): string
    {
        $extension = strtolower((string) $file->getClientOriginalExtension());

        return in_array($extension, ['jpg', 'jpeg', 'png', 'webp'], true)
            ? ($extension === 'jpeg' ? 'jpg' : $extension)
            : 'jpg';
    }

    private function applyExifOrientation(\GdImage $image, UploadedFile $file): \GdImage
    {
        if (!function_exists('exif_read_data')) {
            return $image;
        }

        $realPath = $file->getRealPath();
        if (!$realPath || !is_file($realPath)) {
            return $image;
        }

        try {
            $exif = @exif_read_data($realPath);
            $orientation = (int) ($exif['Orientation'] ?? 1);
        } catch (\Throwable $e) {
            return $image;
        }

        return match ($orientation) {
            3 => imagerotate($image, 180, 0) ?: $image,
            6 => imagerotate($image, -90, 0) ?: $image,
            8 => imagerotate($image, 90, 0) ?: $image,
            default => $image,
        };
    }

    private function encodeImageToTargetSize(\GdImage $image, string $extension): string
    {
        if ($extension === 'png') {
            $output = $this->captureImageOutput(fn () => imagepng($image, null, 6));
            if ($output !== '' && strlen($output) <= self::IMAGE_TARGET_MAX_BYTES) {
                return $output;
            }
            $extension = 'jpg';
        }

        if ($extension === 'webp' && function_exists('imagewebp')) {
            for ($quality = 82; $quality >= 45; $quality -= 7) {
                $output = $this->captureImageOutput(fn () => imagewebp($image, null, $quality));
                if ($output !== '' && strlen($output) <= self::IMAGE_TARGET_MAX_BYTES) {
                    return $output;
                }
            }
            $fallback = $this->captureImageOutput(fn () => imagewebp($image, null, 40));
            if ($fallback !== '') {
                return $fallback;
            }
            $extension = 'jpg';
        }

        if ($extension === 'jpg') {
            $background = imagecreatetruecolor(imagesx($image), imagesy($image));
            $white = imagecolorallocate($background, 255, 255, 255);
            imagefill($background, 0, 0, $white);
            imagecopy($background, $image, 0, 0, 0, 0, imagesx($image), imagesy($image));

            for ($quality = 82; $quality >= 40; $quality -= 6) {
                $output = $this->captureImageOutput(fn () => imagejpeg($background, null, $quality));
                if ($output !== '' && strlen($output) <= self::IMAGE_TARGET_MAX_BYTES) {
                    imagedestroy($background);
                    return $output;
                }
            }

            $fallback = $this->captureImageOutput(fn () => imagejpeg($background, null, 35));
            imagedestroy($background);
            return $fallback;
        }

        return $this->captureImageOutput(fn () => imagejpeg($image, null, 75));
    }

    private function captureImageOutput(callable $callback): string
    {
        ob_start();
        $result = $callback();
        $output = ob_get_clean();

        if ($result === false || $output === false) {
            return '';
        }

        return $output;
    }

    public function seen(Request $request, Story $story)
    {
        if ($story->expires_at && $story->expires_at->isPast()) {
            return response()->json(['message' => 'Story süresi dolmuş.'], 410);
        }

        StoryView::query()->updateOrCreate(
            [
                'story_id' => $story->id,
                'user_id' => $request->user()->id,
            ],
            [
                'viewed_at' => now(),
            ]
        );

        return response()->json(['status' => 'ok']);
    }

    public function destroy(Request $request, Story $story)
    {
        if ((int) $story->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $story->delete();

        return response()->json(['status' => 'deleted']);
    }

    private function canAccessStory(int $viewerId, Story $story): bool
    {
        if ($story->expires_at && $story->expires_at->isPast()) {
            return false;
        }

        if ((int) $story->user_id === $viewerId) {
            return true;
        }

        $story->loadMissing('user:id,is_private_account');

        $isCloseFriends = (bool) $story->close_friends_only || in_array($story->audience, ['close_friends'], true);
        if ($isCloseFriends) {
            return CloseFriend::query()
                ->where('user_id', $story->user_id)
                ->where('friend_id', $viewerId)
                ->exists();
        }

        if (!(bool) optional($story->user)->is_private_account) {
            return true;
        }

        return UserFollow::query()
            ->where('follower_id', $viewerId)
            ->where('followed_id', $story->user_id)
            ->where('status', 'accepted')
            ->exists();
    }
}
