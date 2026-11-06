<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Models\PostHide;
use App\Models\UserFollow;
use App\Models\PostLike;
use App\Models\PostSave;
use App\Models\PostMedia;
use App\Models\SiteContent;
use App\Models\UserBlock;
use App\Models\UserNotification;
use App\Services\ContentModerationService;
use App\Services\ExpoPushService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class PostController extends Controller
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

    private function isWebPsychologistCommunityScope(?string $scope): bool
    {
        return trim((string) $scope) === 'psychologists_web';
    }

    private function excludeWebPsychologistCommunityPosts($query)
    {
        return $query->where(function ($builder) {
            $builder
                ->whereNull('tags')
                ->orWhereJsonDoesntContain('tags', Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST);
        });
    }

    private function includeOnlyWebPsychologistCommunityPosts($query)
    {
        return $query->whereJsonContains('tags', Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST);
    }

    private function normalizedAgendas(): array
    {
        $items = SiteContent::query()->where('key', 'gundemler')->value('data') ?? [];

        return collect(is_array($items) ? $items : [])->map(function ($item, $index) {
            $id = trim((string) ($item['id'] ?? ''));
            $title = trim((string) ($item['title'] ?? $item['name'] ?? ''));

            if ($id === '' || $title === '') {
                return null;
            }

            return [
                'id' => $id,
                'title' => $title,
                'description' => trim((string) ($item['description'] ?? '')),
                'badge' => trim((string) ($item['badge'] ?? '')),
                'color' => trim((string) ($item['color'] ?? '#A34A38')),
                'order' => (int) ($item['order'] ?? $index),
            ];
        })->filter()->sortBy('order')->values()->all();
    }

    private function findAgendaMeta(?string $agendaId): ?array
    {
        $needle = trim((string) $agendaId);
        if ($needle === '') {
            return null;
        }

        foreach ($this->normalizedAgendas() as $agenda) {
            if (($agenda['id'] ?? '') === $needle) {
                return $agenda;
            }
        }

        return null;
    }

    private function attachAgendaMeta(array $postArr): array
    {
        $agendaId = trim((string) ($postArr['agenda_id'] ?? ''));
        if ($agendaId === '') {
            return $postArr;
        }

        $postArr['agenda'] = $this->findAgendaMeta($agendaId);
        return $postArr;
    }

    public function agendas(Request $request)
    {
        $items = collect($this->normalizedAgendas())->map(function ($agenda) {
            $postCount = Post::query()
                ->where('agenda_id', $agenda['id'])
                ->where('is_archived', false)
                ->count();

            return array_merge($agenda, ['post_count' => $postCount]);
        })->values()->all();

        return response()->json($items);
    }

    private function isPremiumActive($user): bool
    {
        if (!$user || !$user->is_premium) {
            return false;
        }

        return !$user->premium_until || $user->premium_until->isFuture();
    }

    private function maskAnonymousPost(array $postArr): array
    {
        $isAnonymous = (bool) ($postArr['is_anonymous'] ?? false);
        if (!$isAnonymous) {
            return $postArr;
        }

        $postArr['anonymous'] = true;
        $postArr['user'] = array_merge($postArr['user'] ?? [], [
            'id' => null,
            'name' => 'Anonim',
            'username' => 'anonim',
            'profile_image' => null,
            'avatar_url' => null,
        ]);

        return $postArr;
    }

    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) return;
        try {
            Http::timeout(5)->withBasicAuth(...explode(':', $key, 2))
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => $name,
                    'data' => $data,
                ]);
        } catch (\Throwable $e) {
            Log::warning('Ably publish (post): ' . $e->getMessage());
        }
    }

    private function hiddenPostIdsForUser(int $userId)
    {
        return PostHide::query()
            ->where('user_id', $userId)
            ->pluck('post_id');
    }

    public function hashtags(Request $request)
    {
        $data = $request->validate(['q' => 'nullable|string|max:100', 'limit' => 'nullable|integer|min:1|max:50']);
        $userId = (int) $request->user()->id;
        $query = Post::query()->select(['id', 'caption', 'tags'])
            ->where('is_archived', false)->whereNull('agenda_id')
            ->whereHas('user', fn ($q) => $q->where('is_private_account', false))
            ->whereNotIn('id', $this->hiddenPostIdsForUser($userId))
            ->whereNotIn('user_id', $this->blockedUserIdsForViewer($userId));
        $this->excludeWebPsychologistCommunityPosts($query);

        return response()->json(['items' => app(\App\Services\HashtagCatalog::class)->suggestions(
            $query->cursor(), (string) ($data['q'] ?? ''), (int) ($data['limit'] ?? 20)
        )]);
    }

    public function index(Request $request)
    {
        $userId = $request->user()->id;
        $perPage = max(1, min(50, (int) $request->input('per_page', 0)));
        $page = max(1, (int) $request->input('page', 1));
        $feedScope = (string) $request->input('feed_scope', 'for_you');
        $authorRole = $request->input('author_role');
        $authorName = trim((string) $request->input('author_name', ''));
        $publicOnly = $request->boolean('public_only');
        $hashtag = trim((string) $request->input('hashtag', ''));
        $agendaId = trim((string) $request->input('agenda_id', ''));
        $communityScope = trim((string) $request->input('community_scope', ''));
        $normalizedHashtag = ltrim($hashtag, '#');

        $allowedUserIds = UserFollow::query()
            ->where('follower_id', $userId)
            ->where('status', 'accepted')
            ->pluck('followed_id')
            ->push($userId)
            ->unique()
            ->values();

        $query = Post::query()
            ->visibleTo((int) $userId)
            ->with(['user:id,name,username,profile_image,avatar_url,role,is_psychologist_approved,is_private_account,is_premium,premium_until', 'media'])
            ->withCount(['likes', 'comments', 'saves'])
            ->where('is_archived', false);
        $hiddenPostIds = $this->hiddenPostIdsForUser($userId);
        $blockedUserIds = $this->blockedUserIdsForViewer($userId);

        if ($hiddenPostIds->isNotEmpty()) {
            $query->whereNotIn('id', $hiddenPostIds);
        }

        if ($blockedUserIds->isNotEmpty()) {
            $query->whereNotIn('user_id', $blockedUserIds);
        }

        if ($this->isWebPsychologistCommunityScope($communityScope)) {
            $this->includeOnlyWebPsychologistCommunityPosts($query);
        } else {
            $this->excludeWebPsychologistCommunityPosts($query);
        }

        app(\App\Services\PostRepostService::class)->enrich($query, $userId, $feedScope === 'for_you' ? $allowedUserIds : null);

        if ($feedScope === 'for_you') {
            $query
                ->where(function ($q) use ($allowedUserIds, $blockedUserIds) {
                    $q->whereIn('user_id', $allowedUserIds)->orWhere(fn ($p) => $p->repostable()->whereHas('reposts', fn ($r) => $r->whereIn('user_id', $allowedUserIds->diff($blockedUserIds))->whereHas('user')));
                })
                ->whereNull('agenda_id');
        } elseif ($feedScope === 'discover') {
            $query
                ->whereHas('user', function ($q) {
                    $q->where('is_private_account', false);
                })
                ->whereNotIn('user_id', $allowedUserIds)
                ->whereNull('agenda_id');
        } elseif ($feedScope === 'agenda') {
            if ($agendaId !== '') {
                $query->where(function ($agendaQuery) use ($allowedUserIds) {
                    $agendaQuery->whereHas('user', function ($q) {
                        $q->where('is_private_account', false);
                    })->orWhereIn('user_id', $allowedUserIds);
                });
            } else {
                $query
                    ->whereHas('user', function ($q) {
                        $q->where('is_private_account', false);
                    })
                    ->where(function ($tagQuery) {
                        $tagQuery
                            ->whereNotNull('tags')
                            ->where('tags', '!=', '[]')
                            ->orWhere('caption', 'like', '%#%');
                    })
                    ->orderByDesc('likes_count')
                    ->orderByDesc('comments_count')
                    ->orderByDesc('created_at');
            }
        } elseif ($publicOnly) {
            $query->whereHas('user', function ($q) {
                $q->where('is_private_account', false);
            })->whereNull('agenda_id');
        } else {
            $query->where(function ($query) use ($allowedUserIds) {
                $query->whereHas('user', function ($q) {
                    $q->where('is_private_account', false);
                })->orWhereIn('user_id', $allowedUserIds);
            })->whereNull('agenda_id');
        }

        if ($authorRole) {
            $query->whereHas('user', function ($q) use ($authorRole) {
                $q->where('role', $authorRole);
            });
        }

        if ($authorName !== '') {
            $query->whereHas('user', function ($q) use ($authorName) {
                $q->where('name', 'like', '%' . $authorName . '%');
            });
        }

        if ($normalizedHashtag !== '') {
            $tagWithHash = '#' . $normalizedHashtag;
            $query->where(function ($hashtagQuery) use ($normalizedHashtag, $tagWithHash) {
                $hashtagQuery
                    ->whereJsonContains('tags', $normalizedHashtag)
                    ->orWhereJsonContains('tags', $tagWithHash)
                    ->orWhereJsonContains('tags->topics', $normalizedHashtag)
                    ->orWhereJsonContains('tags->topics', $tagWithHash)
                    ->orWhere('caption', 'like', '%' . $tagWithHash . '%');
            });
        }

        if ($agendaId !== '') {
            $query->where('agenda_id', $agendaId);
        }

        if ($feedScope === 'agenda' && $agendaId !== '') {
            $query->latest();
        } elseif ($feedScope !== 'agenda') {
            $query->latest();
        }

        if ($perPage > 0) {
            $paginator = $query->paginate($perPage, ['*'], 'page', $page);
            $posts = collect($paginator->items());
        } else {
            $posts = $query->get();
        }

        $likedIds = PostLike::query()
            ->where('user_id', $userId)
            ->pluck('post_id')
            ->flip();

        $savedIds = PostSave::query()
            ->where('user_id', $userId)
            ->pluck('post_id')
            ->flip();

        $data = $posts->map(function ($post) use ($likedIds, $savedIds) {
            $postArr = array_merge($post->toArray(), app(\App\Services\PostRepostService::class)->metadata($post));
            unset($postArr['reposts']);
            $postArr['liked_by_me'] = isset($likedIds[$post->id]);
            $postArr['saved_by_me'] = isset($savedIds[$post->id]);
            $postArr['likes_count'] = $post->likes_count ?? $post->likes()->count();
            $postArr['comments_count'] = $post->comments_count ?? $post->comments()->count();
            $postArr['saves_count'] = $post->saves_count ?? $post->saves()->count();
            return $this->attachAgendaMeta($this->maskAnonymousPost($postArr));
        });

        if ($perPage > 0) {
            return response()->json([
                'items' => $data->values(),
                'meta' => [
                    'page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'has_more' => $paginator->hasMorePages(),
                ],
            ]);
        }

        return response()->json($data->values());
    }

    public function show(Request $request, Post $post)
    {
        $author = $post->user;
        abort_if(!$author || $post->is_archived, 404);
        abort_if(app(\App\Services\PostRepostService::class)->blockedIds((int) $request->user()->id)->contains($post->user_id), 404);
        if ($author->is_private_account && (int) $author->id !== (int) $request->user()->id) {
            abort_unless(UserFollow::where('follower_id', $request->user()->id)->where('followed_id', $author->id)->where('status', 'accepted')->exists(), 404);
        }
        $userId = (int) $request->user()->id;
        $isHidden = PostHide::query()
            ->where('post_id', $post->id)
            ->where('user_id', $userId)
            ->exists();

        if ($isHidden) {
            return response()->json(['message' => 'Bu gönderi gizlendi.'], 404);
        }

        $post->load(['user:id,name,username,profile_image,avatar_url,is_private_account,is_premium,premium_until', 'media']);

        $likedByMe = PostLike::query()
            ->where('post_id', $post->id)
            ->where('user_id', $userId)
            ->exists();
        $savedByMe = PostSave::query()
            ->where('post_id', $post->id)
            ->where('user_id', $userId)
            ->exists();

        $postArr = array_merge($post->toArray(), app(\App\Services\PostRepostService::class)->metadata($post));
            unset($postArr['reposts']);
        $postArr['liked_by_me'] = $likedByMe;
        $postArr['saved_by_me'] = $savedByMe;
        $postArr['likes_count'] = $post->likes()->count();
        $postArr['comments_count'] = $post->comments()->count();
        $postArr['saves_count'] = $post->saves()->count();
        $postArr = $this->maskAnonymousPost($postArr);

        return response()->json($postArr);
    }

    public function likers(Request $request, Post $post)
    {
        abort_unless(Post::whereKey($post->id)->visibleTo((int) $request->user()->id)->exists(), 404);
        $likers = PostLike::query()
            ->where('post_likes.post_id', $post->id)
            ->join('users', 'users.id', '=', 'post_likes.user_id')
            ->orderByDesc('post_likes.id')
            ->get([
                'users.id',
                'users.name',
                'users.username',
                'users.role',
                'users.profile_image',
                'users.avatar_url',
            ]);

        return response()->json($likers);
    }

    public function store(Request $request)
    {
        // Multipart calismayan sunucularda istemci base64 gonderir.
        $b64Music = \App\Support\Base64Media::toUploadedFile($request->input('music_base64'), 'post-audio');
        if ($b64Music && !$request->files->has('music')) {
            $request->files->set('music', $b64Music);
        }
        $b64Images = $request->input('images_base64');
        if (is_array($b64Images) && !$request->files->has('images')) {
            $resolved = [];
            foreach ($b64Images as $b64) {
                $f = \App\Support\Base64Media::toUploadedFile($b64, 'post-image');
                if ($f) {
                    $resolved[] = $f;
                }
            }
            if ($resolved) {
                $request->files->set('images', $resolved);
            }
        }

        $data = $request->validate([
            'caption' => 'nullable|string|max:4000',
            'title' => 'nullable|string|max:255',
            'tags' => 'nullable',
            'community_scope' => 'nullable|string|max:80',
            'location' => 'nullable|string|max:255',
            'agenda_id' => 'nullable|string|max:80',
            'is_anonymous' => 'nullable|boolean',
            'comments_closed' => 'nullable|boolean',
            // m4a bir mp4 konteyneridir; sunucu icerigi mp4/m4v olarak
            // sniff'leyebiliyor, bu yuzden bu uzantilar da kabul edilmeli.
            'music' => 'nullable|file|mimes:mp3,m4a,wav,aac,ogg,webm,mp4,m4v|max:15360',
            'music_duration_seconds' => 'nullable|integer|min:0|max:86400',
            'images' => 'nullable|array',
            'images.*' => 'file|mimes:jpg,jpeg,png,webp|max:10240',
            // Video: en fazla ~50 MB ve 60 sn (sunucuda php upload_max_filesize/post_max_size >= 64M olmali)
            'video' => 'nullable|file|mimes:mp4,mov,m4v|max:51200',
            'video_duration_seconds' => 'nullable|integer|min:0|max:3600',
        ]);

        $hasImages = $request->hasFile('images');
        $hasCaption = !empty(trim((string) ($data['caption'] ?? '')));
        $hasMusic = $request->hasFile('music');
        $hasVideo = $request->hasFile('video');

        if (isset($data['video_duration_seconds']) && (int) $data['video_duration_seconds'] > 60) {
            return response()->json([
                'message' => 'Video en fazla 60 saniye olabilir.',
                'errors' => ['video' => ['Video en fazla 60 saniye olabilir.']],
            ], 422);
        }

        if (!$hasImages && !$hasCaption && !$hasMusic && !$hasVideo) {
            return response()->json([
                'message' => 'En az bir görsel, video, metin veya ses kaydı zorunludur.',
                'errors' => [
                    'caption' => ['Metin, görsel, video veya ses kaydı ekleyin.'],
                ],
            ], 422);
        }

        foreach ([
            $data['caption'] ?? null,
            $data['title'] ?? null,
            $data['location'] ?? null,
        ] as $moderatedField) {
            $moderation = app(ContentModerationService::class)->moderate($moderatedField);
            if ($moderation['blocked']) {
                return response()->json([
                    'message' => $moderation['reason'],
                    'errors' => [
                        'caption' => [$moderation['reason']],
                    ],
                ], 422);
            }
        }

        $tags = [];
        $userTags = [];
        if (!empty($data['tags'])) {
            $rawTags = $data['tags'];

            if (is_string($rawTags)) {
                $decoded = json_decode($rawTags, true);
                if (is_array($decoded)) {
                    $rawTags = $decoded;
                }
            }

            if (is_array($rawTags)) {
                if (array_is_list($rawTags)) {
                    $tags = $rawTags;
                } else {
                    $topicTags = $rawTags['topics'] ?? [];
                    $tags = is_array($topicTags) ? $topicTags : [];
                    $userTagData = \Illuminate\Support\Facades\Validator::make([
                        'user_tags' => $rawTags['user_tags'] ?? [],
                    ], [
                        'user_tags' => 'array|max:200',
                        'user_tags.*' => 'array',
                        'user_tags.*.user_id' => 'required|integer|exists:users,id',
                        'user_tags.*.username' => 'nullable|string|max:255',
                        'user_tags.*.name' => 'nullable|string|max:255',
                        'user_tags.*.x' => 'required|numeric|between:0,1',
                        'user_tags.*.y' => 'required|numeric|between:0,1',
                        'user_tags.*.asset_key' => 'nullable|string|max:2048',
                        'user_tags.*.asset_index' => 'required|integer|min:0|max:'.(count($request->file('images', [])) - 1),
                    ])->validate();
                    $userTags = collect($userTagData['user_tags'])
                        ->map(fn ($tag) => \Illuminate\Support\Arr::only($tag, ['user_id', 'username', 'name', 'x', 'y', 'asset_key', 'asset_index']))
                        ->unique(fn ($tag) => $tag['asset_index'].':'.$tag['user_id'])
                        ->values()->all();
                }
            }
        }

        $communityScope = trim((string) ($data['community_scope'] ?? $request->input('community_scope', '')));
        if ($this->isWebPsychologistCommunityScope($communityScope)) {
            if ($request->user()->role !== 'psychologist') {
                return response()->json([
                    'message' => 'Bu topluluk paylasimi yalnizca psikolog hesaplari icin kullanilabilir.',
                    'errors' => [
                        'community_scope' => ['Bu topluluk yalnizca psikologlar icindir.'],
                    ],
                ], 422);
            }

            $tags[] = Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST;
        }

        $tags = collect($tags)
            ->map(fn ($tag) => trim((string) $tag))
            ->filter()
            ->unique()
            ->values()
            ->all();

        $agendaId = trim((string) ($data['agenda_id'] ?? ''));
        if ($agendaId !== '' && !$this->findAgendaMeta($agendaId)) {
            return response()->json([
                'message' => 'Geçersiz gündem seçimi.',
                'errors' => [
                    'agenda_id' => ['Seçilen gündem bulunamadı.'],
                ],
            ], 422);
        }

        $musicPath = null;
        if ($request->hasFile('music')) {
            $musicPath = 'storage/' . $request->file('music')->store('posts_music', 'public');
        }

        $videoPath = null;
        if ($hasVideo) {
            $videoPath = 'storage/' . $request->file('video')->store('posts_video', 'public');
        }

        $shareAsAnonymous = (bool) ($data['is_anonymous'] ?? false);
        if ($shareAsAnonymous && !$this->isPremiumActive($request->user())) {
            return response()->json([
                'message' => 'Anonim paylasim yalnizca aktif premium aboneler icin kullanilabilir.',
                'errors' => [
                    'is_anonymous' => ['Anonim paylasim icin aktif premium abonelik gerekli.'],
                ],
            ], 422);
        }

        $post = Post::create([
            'user_id' => $request->user()->id,
            'caption' => $data['caption'] ?? null,
            'title' => $data['title'] ?? null,
            'tags' => $tags,
            ...($userTags ? ['user_tags' => $userTags] : []),
            'location' => $data['location'] ?? null,
            'agenda_id' => $agendaId !== '' ? $agendaId : null,
            'music_path' => $musicPath,
            'music_duration_seconds' => isset($data['music_duration_seconds']) ? (int) $data['music_duration_seconds'] : null,
            'video_path' => $videoPath,
            'video_duration_seconds' => isset($data['video_duration_seconds']) ? (int) $data['video_duration_seconds'] : null,
            'is_anonymous' => $shareAsAnonymous,
            'comments_closed' => (bool) ($data['comments_closed'] ?? false),
            'hide_likes' => false,
            'is_archived' => false,
        ]);

        $files = $request->file('images');
        if ($files) {
            $files = is_array($files) ? $files : [$files];

            foreach ($files as $index => $file) {
                $path = $file->store('posts', 'public');
                PostMedia::create([
                    'post_id' => $post->id,
                    'path' => 'storage/' . $path,
                    'sort_order' => $index,
                ]);
            }
        }

        if ($videoPath) {
            PostMedia::create(['post_id' => $post->id, 'path' => $videoPath, 'sort_order' => 0]);
        }

        $post->load(['user:id,name,username,profile_image,avatar_url,is_private_account,is_premium,premium_until', 'media']);
        \App\Http\Controllers\Api\PublicExpertController::bust();

        $this->publishAbly('posts:all', 'post.created', ['id' => $post->id, 'user_id' => $post->user_id]);

        return response()->json($this->attachAgendaMeta($this->maskAnonymousPost($post->toArray())), 201);
    }

    public function toggleLike(Request $request, Post $post)
    {
        abort_unless(Post::whereKey($post->id)->visibleTo((int) $request->user()->id)->exists(), 404);
        $userId = $request->user()->id;
        $existing = PostLike::query()
            ->where('post_id', $post->id)
            ->where('user_id', $userId)
            ->first();

        if ($existing) {
            $existing->delete();
            $liked = false;
        } else {
            PostLike::create([
                'post_id' => $post->id,
                'user_id' => $userId,
            ]);
            $liked = true;

            if ((int) $post->user_id !== (int) $userId) {
                $actorName = (string) ($request->user()?->name ?? 'Bir kullanıcı');

                $actorProfileImage = $request->user()?->profile_image
                    ? 'storage/' . ltrim((string) $request->user()->profile_image, '/')
                    : null;
                $actorAvatarUrl = $request->user()?->avatar_url;
                $postPreviewImage = $post->media()->orderBy('sort_order')->value('path');

                $notificationData = [
                    'type' => 'post_like',
                    'post_id' => (int) $post->id,
                    'actor_id' => (int) $userId,
                    'actor_name' => $actorName,
                    'actor_profile_image' => $actorProfileImage,
                    'actor_avatar_url' => $actorAvatarUrl,
                    'post_preview_image' => $postPreviewImage,
                ];

                UserNotification::create([
                    'user_id' => (int) $post->user_id,
                    'title' => $actorName . ' gönderini beğendi',
                    'body' => 'Gönderine yeni bir beğeni geldi.',
                    'data' => $notificationData,
                    'is_read' => false,
                ]);

                app(ExpoPushService::class)->sendPushToUser(
                    (int) $post->user_id,
                    $actorName . ' gönderini beğendi',
                    'Gönderine yeni bir beğeni geldi.',
                    $notificationData
                );
            }
        }

        return response()->json([
            'liked' => $liked,
            'likes_count' => $post->likes()->count(),
        ]);
    }

    public function toggleSave(Request $request, Post $post)
    {
        abort_unless(Post::whereKey($post->id)->visibleTo((int) $request->user()->id)->exists(), 404);
        $userId = $request->user()->id;
        $existing = PostSave::query()
            ->where('post_id', $post->id)
            ->where('user_id', $userId)
            ->first();

        if ($existing) {
            $existing->delete();
            $saved = false;
        } else {
            PostSave::create([
                'post_id' => $post->id,
                'user_id' => $userId,
            ]);
            $saved = true;
        }

        return response()->json([
            'saved' => $saved,
            'saves_count' => $post->saves()->count(),
        ]);
    }

    public function saved(Request $request)
    {
        $userId = $request->user()->id;
        $hiddenPostIds = $this->hiddenPostIdsForUser($userId);

        $posts = Post::query()
            ->visibleTo((int) $userId)
            ->where('is_archived', false)
            ->whereHas('saves', function ($query) use ($userId) {
                $query->where('user_id', $userId);
            })
            ->where(function ($query) {
                $query
                    ->whereNull('tags')
                    ->orWhereJsonDoesntContain('tags', Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST);
            })
            ->when($hiddenPostIds->isNotEmpty(), function ($query) use ($hiddenPostIds) {
                $query->whereNotIn('id', $hiddenPostIds);
            })
            ->with(['user:id,name,username,profile_image,avatar_url,role,is_private_account,is_premium,premium_until', 'media'])
            ->withCount(['likes', 'comments', 'saves'])
            ->latest()
            ->get();

        $likedIds = PostLike::query()
            ->where('user_id', $userId)
            ->pluck('post_id')
            ->flip();

        $savedIds = PostSave::query()
            ->where('user_id', $userId)
            ->pluck('post_id')
            ->flip();

        $data = $posts->map(function ($post) use ($likedIds, $savedIds) {
            $postArr = array_merge($post->toArray(), app(\App\Services\PostRepostService::class)->metadata($post));
            unset($postArr['reposts']);
            $postArr['liked_by_me'] = isset($likedIds[$post->id]);
            $postArr['saved_by_me'] = isset($savedIds[$post->id]);
            $postArr['likes_count'] = $post->likes_count ?? $post->likes()->count();
            $postArr['comments_count'] = $post->comments_count ?? $post->comments()->count();
            $postArr['saves_count'] = $post->saves_count ?? $post->saves()->count();
            return $postArr;
        });

        return response()->json($data->values());
    }

    public function hide(Request $request, Post $post)
    {
        $userId = (int) $request->user()->id;

        if ((int) $post->user_id === $userId) {
            return response()->json(['message' => 'Kendi gönderinizi gizleyemezsiniz.'], 422);
        }

        PostHide::query()->firstOrCreate([
            'post_id' => $post->id,
            'user_id' => $userId,
        ]);

        return response()->json([
            'hidden' => true,
            'post_id' => $post->id,
            'message' => 'Gönderi gizlendi.',
        ]);
    }

    public function updateSettings(Request $request, Post $post)
    {
        if ((int) $post->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Bu gönderiyi düzenleme yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'hide_likes' => 'nullable|boolean',
            'comments_closed' => 'nullable|boolean',
            'reposts_allowed' => 'sometimes|boolean',
        ]);

        if (array_key_exists('hide_likes', $data)) {
            $post->hide_likes = (bool) $data['hide_likes'];
        }
        if (array_key_exists('comments_closed', $data)) {
            $post->comments_closed = (bool) $data['comments_closed'];
        }
        if (array_key_exists('reposts_allowed', $data)) {
            $post->reposts_allowed = (bool) $data['reposts_allowed'];
        }
        $post->save();

        return response()->json([
            'id' => $post->id,
            'reposts_allowed' => (bool) $post->reposts_allowed,
            'can_repost' => app(\App\Services\PostRepostService::class)->metadata($post)['can_repost'],
            'hide_likes' => (bool) $post->hide_likes,
            'comments_closed' => (bool) $post->comments_closed,
        ]);
    }

    public function toggleArchive(Request $request, Post $post)
    {
        if ((int) $post->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Bu gönderiyi arşivleme yetkiniz yok.'], 403);
        }

        $post->is_archived = !$post->is_archived;
        $post->save();
        \App\Http\Controllers\Api\PublicExpertController::bust();

        return response()->json([
            'id' => $post->id,
            'archived' => (bool) $post->is_archived,
        ]);
    }

    public function destroy(Request $request, Post $post)
    {
        if ((int) $post->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Bu gönderiyi silme yetkiniz yok.'], 403);
        }

        $post->loadMissing('media');

        foreach ($post->media as $media) {
            $path = ltrim((string) $media->path, '/');
            if ($path !== '' && str_starts_with($path, 'storage/')) {
                Storage::disk('public')->delete(substr($path, 8));
            }
            $media->delete();
        }

        if ($post->music_path) {
            $musicPath = ltrim((string) $post->music_path, '/');
            if ($musicPath !== '' && str_starts_with($musicPath, 'storage/')) {
                Storage::disk('public')->delete(substr($musicPath, 8));
            }
        }

        if ($post->video_path) {
            $videoPath = ltrim((string) $post->video_path, '/');
            if ($videoPath !== '' && str_starts_with($videoPath, 'storage/')) {
                Storage::disk('public')->delete(substr($videoPath, 8));
            }
        }

        $post->likes()->delete();
        $post->saves()->delete();
        $post->comments()->delete();
        $postId = $post->id;
        $post->delete();
        \App\Http\Controllers\Api\PublicExpertController::bust();

        $this->publishAbly('posts:all', 'post.deleted', ['id' => $postId]);

        return response()->json(['status' => 'deleted']);
    }
}
