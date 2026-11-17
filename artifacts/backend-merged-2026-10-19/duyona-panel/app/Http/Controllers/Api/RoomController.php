<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\LivekitSetting;
use App\Models\Room;
use App\Models\RoomCategory;
use App\Models\RoomCategoryReminderPreference;
use App\Models\RoomJoinRequest;
use App\Models\RoomQuestion;
use App\Models\RoomReminder;
use App\Models\RoomTag;
use App\Models\User;
use App\Models\UserDeviceToken;
use App\Models\UserFollow;
use App\Models\UserNotification;
use App\Support\Base64Media;
use App\Support\RoomTagCatalog;
use App\Services\ExpoPushService;
use Agence104\LiveKit\RoomServiceClient;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;
use Livekit\TrackType;

class RoomController extends Controller
{
    private const OWNER_ABSENCE_TIMEOUT_SECONDS = 300;

    private function canCreateRoom(User $user): bool
    {
        if ($user->role === 'admin') {
            return true;
        }

        $hasCompletedRoomTraining = Certificate::query()
            ->where('user_id', $user->id)
            ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
            ->exists();

        return (bool) $user->is_room_manager_candidate && $hasCompletedRoomTraining;
    }

    public function categories()
    {
        RoomTagCatalog::ensureDefaults();

        return response()->json(
            RoomCategory::query()
                ->orderBy('title')
                ->get(['id', 'title'])
        );
    }

    public function tags(Request $request)
    {
        RoomTagCatalog::ensureDefaults();

        $query = RoomTag::query();
        if ($request->filled('category_id')) {
            $query->where('category_id', $request->category_id);
        }

        return response()->json(
            $query
                ->orderBy('title')
                ->get(['id', 'title', 'category_id'])
        );
    }

    public function store(Request $request)
    {
        $user = $request->user();

        if ($user->is_banned || $user->is_suspended) {
            return response()->json(['message' => 'Hesabınız kısıtlanmış durumda.'], 403);
        }

        if (!$this->canCreateRoom($user)) {
            return response()->json(['message' => 'Sohbet odası açma yetkiniz yok.'], 403);
        }

        $existingOwnedRooms = Room::query()
            ->where('user_id', $user->id)
            ->where('is_ended', false)
            ->get();

        $hasFuturePlannedRoom = $existingOwnedRooms->contains(function ($room) {
            if ($room->room_mode !== 'planned') {
                return false;
            }

            if (!$room->scheduled_at) {
                return true;
            }

            try {
                return $room->scheduled_at->isFuture();
            } catch (\Throwable $e) {
                return true;
            }
        });

        $hasVisibleLiveRoom = false;
        $client = $this->makeLivekitClient();
        $liveParticipantCounts = [];
        if ($client) {
            try {
                $liveRooms = $client->listRooms()->getRooms();
                foreach ($liveRooms as $liveRoom) {
                    $liveParticipantCounts[(string) $liveRoom->getName()] = (int) $liveRoom->getNumParticipants();
                }
            } catch (\Throwable $e) {
                $liveParticipantCounts = [];
            }
        }

        foreach ($existingOwnedRooms as $ownedRoom) {
            if ($ownedRoom->room_mode === 'planned') {
                continue;
            }

            $cachedCount = Cache::get('room_count:' . $ownedRoom->room_id);
            $participantCount = (int) ($liveParticipantCounts[$ownedRoom->room_id] ?? $cachedCount ?? 0);
            if ($participantCount > 0) {
                $hasVisibleLiveRoom = true;
                break;
            }
        }

        if ($hasFuturePlannedRoom || $hasVisibleLiveRoom) {
            return response()->json([
                'message' => 'Aktif ya da planlanmış bir sohbet odanız varken ikinci bir oda oluşturamazsınız.',
            ], 422);
        }

        $tagsInput = $request->input('tags', []);
        if (is_string($tagsInput)) {
            $decoded = json_decode($tagsInput, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $tagsInput = $decoded;
            }
        }
        if (!is_array($tagsInput)) {
            $tagsInput = [];
        }
        $request->merge(['tags' => $tagsInput]);

        $coverFileRules = 'nullable|file|mimes:jpg,jpeg,png,webp|max:10240';
        $data = $request->validate([
            'room_title' => 'required|string|max:255',
            'description' => 'required|string',
            'category_id' => 'required|integer',
            'tags' => 'nullable|array',
            'max_participants' => 'nullable|integer|min:1',
            'participant_limit' => 'nullable|integer|min:1',
            'capacity' => 'nullable|integer|min:1',
            'max_users' => 'nullable|integer|min:1',
            'allow_anonymous' => 'nullable|boolean',
            'room_mode' => 'nullable|string|max:20',
            'scheduled_at' => 'nullable|date',
            'allow_mic' => 'required|boolean',
            'allow_questions' => 'required|boolean',
            'allow_donation' => 'required|boolean',
            'cover_preset' => 'nullable|string|in:sahil,safak,gece,tepeler,yagmur,nefes',
            'room_cover' => $coverFileRules,
            'room_cover_base64' => 'nullable|string|max:13981120',
            'cover_image' => $coverFileRules,
            'cover' => $coverFileRules,
            'image' => $coverFileRules,
        ]);

        $coverFile =
            $request->file('room_cover')
            ?? $request->file('cover_image')
            ?? $request->file('cover')
            ?? $request->file('image');

        $coverPath = isset($data['cover_preset']) ? 'preset:' . $data['cover_preset'] : null;
        $temporaryCover = null;
        try {
            if (!$coverFile && $request->filled('room_cover_base64')) {
                $temporaryCover = Base64Media::toUploadedFile($data['room_cover_base64'], 'room-cover');
                if (!$temporaryCover) {
                    throw ValidationException::withMessages(['room_cover' => 'Kapak fotoğrafı okunamadı.']);
                }
                Validator::make(['room_cover' => $temporaryCover], ['room_cover' => $coverFileRules])->validate();
                $coverFile = $temporaryCover;
            }
            if ($coverFile) {
                $stored = $coverFile->store('room_covers', 'public');
                if (!$stored) {
                    throw ValidationException::withMessages(['room_cover' => 'Kapak fotoğrafı kaydedilemedi.']);
                }
                $coverPath = 'storage/' . ltrim($stored, '/');
            }
        } finally {
            if ($temporaryCover) {
                @unlink($temporaryCover->getPathname());
            }
        }

        $maxParticipants =
            $data['max_participants']
            ?? $data['participant_limit']
            ?? $data['capacity']
            ?? $data['max_users']
            ?? null;

        $room = Room::create([
            'room_id' => (string) Str::uuid(),
            'room_title' => $data['room_title'],
            'description' => $data['description'],
            'category_id' => $data['category_id'],
            'user_id' => $request->user()->id,
            'tags' => $data['tags'] ?? [],
            'max_participants' => $maxParticipants,
            'room_cover' => $coverPath,
            'allow_anonymous' => (bool) ($data['allow_anonymous'] ?? false),
            'room_mode' => $data['room_mode'] ?? 'now',
            'scheduled_at' => $data['scheduled_at'] ?? null,
            'is_ended' => 0,
            'allow_mic' => $data['allow_mic'],
            'allow_questions' => $data['allow_questions'],
            'allow_donation' => $data['allow_donation'],
        ]);

        $room->loadMissing(['category:id,title', 'user:id,name,username,avatar_url,profile_image']);
        $this->notifyCategoryReminderSubscribers($room, $request->user());
        $this->notifyFollowersForScheduledRoom($room, $request->user());

        return response()->json([
            'id' => $room->id,
            'room_id' => $room->room_id,
            'room_title' => $room->room_title,
            'description' => $room->description,
            'category_id' => $room->category_id,
            'user_id' => $room->user_id,
            'user' => $room->user ? [
                'id' => $room->user->id,
                'name' => $room->user->name,
                'username' => $room->user->username,
                'profile_image' => $room->user->profile_image ? 'storage/' . $room->user->profile_image : null,
                'avatar_url' => $room->user->avatar_url,
            ] : null,
            'tags' => $this->resolveRoomTagTitles($room->tags ?? []),
            'max_participants' => $room->max_participants,
            'room_cover' => $room->room_cover,
            'allow_anonymous' => (bool) ($room->allow_anonymous ?? false),
            'room_mode' => $room->room_mode,
            'scheduled_at' => $room->scheduled_at,
            'join_window_opened_at' => $room->join_window_opened_at,
            'allow_mic' => (bool) $room->allow_mic,
            'allow_questions' => (bool) $room->allow_questions,
            'allow_donation' => (bool) $room->allow_donation,
            'is_ended' => (bool) $room->is_ended,
                    'is_demo' => $room->isDemoRoom(),
                    'demo_expires_at' => $room->demoExpiresAt()?->toIso8601String(),
            'ended_reason' => $room->ended_reason,
        ]);
    }

    public function roomCategoryReminderPreference(Request $request)
    {
        $preference = RoomCategoryReminderPreference::query()
            ->where('user_id', $request->user()->id)
            ->first();

        return response()->json([
            'category_id' => $preference?->category_id,
            'tag_ids' => $preference?->tag_ids ?? [],
        ]);
    }

    public function saveRoomCategoryReminderPreference(Request $request)
    {
        $data = $request->validate([
            'category_id' => 'required|integer|exists:room_categories,id',
            'tag_ids' => 'nullable|array',
            'tag_ids.*' => 'integer|exists:room_tags,id',
        ]);

        $preference = RoomCategoryReminderPreference::query()->updateOrCreate(
            ['user_id' => $request->user()->id],
            [
                'category_id' => (int) $data['category_id'],
                'tag_ids' => array_values(array_map('intval', $data['tag_ids'] ?? [])),
            ]
        );

        return response()->json([
            'status' => 'ok',
            'category_id' => $preference->category_id,
            'tag_ids' => $preference->tag_ids ?? [],
        ]);
    }


    public function roomReminders(Request $request)
    {
        $roomIds = RoomReminder::query()
            ->where('user_id', $request->user()->id)
            ->pluck('room_id')
            ->all();

        $roomIdentifiers = Room::query()
            ->whereIn('id', $roomIds)
            ->pluck('room_id')
            ->filter()
            ->values()
            ->all();

        return response()->json([
            'room_ids' => $roomIdentifiers,
        ]);
    }

    public function saveRoomReminder(Request $request, string $roomId)
    {
        $room = Room::query()->where('room_id', $roomId)->firstOrFail();

        if (!$room->scheduled_at || $room->room_mode !== 'planned') {
            return response()->json(['message' => 'Bu oda icin hatirlatici kurulamaz.'], 422);
        }

        if ($room->user_id === $request->user()->id) {
            return response()->json(['message' => 'Kendi odaniz icin takipci hatirlaticisi kuramazsiniz.'], 422);
        }

        if ($room->is_ended || optional($room->scheduled_at)->isPast()) {
            return response()->json(['message' => 'Bu oda icin hatirlatici su an olusturulamiyor.'], 422);
        }

        $reminder = RoomReminder::query()->updateOrCreate(
            [
                'user_id' => $request->user()->id,
                'room_id' => $room->id,
            ],
            [
                'reminder_sent_at' => null,
                'created_via' => (string) ($request->input('source') ?: 'app'),
            ]
        );

        return response()->json([
            'status' => 'ok',
            'room_id' => $room->room_id,
            'reminder_id' => $reminder->id,
        ]);
    }

    public function deleteRoomReminder(Request $request, string $roomId)
    {
        $room = Room::query()->where('room_id', $roomId)->firstOrFail();

        RoomReminder::query()
            ->where('user_id', $request->user()->id)
            ->where('room_id', $room->id)
            ->delete();

        return response()->json([
            'status' => 'ok',
            'room_id' => $room->room_id,
        ]);
    }

    public function index(Request $request)
    {
        app(\App\Services\DemoLiveRoomService::class)->closeExpired();
        $userId = $request->user()->id;
        $status = $request->input('status');
        $includeCounts = $request->boolean('include_counts');
        $q = $request->input('q');
        $categoryId = $request->input('category_id');
        $mine = $request->boolean('mine');

        $cacheKey = 'rooms:list:v2:' . md5(json_encode([
            'u' => $userId,
            's' => $status,
            'c' => $categoryId,
            'q' => $q,
            'm' => $mine,
            'cnt' => $includeCounts,
        ]));

        $resolver = function () use (
            $userId,
            $status,
            $includeCounts,
            $q,
            $categoryId,
            $mine
        ) {
            $roomColumns = [
                'id',
                'room_id',
                'room_title',
                'description',
                'category_id',
                'user_id',
                'tags',
                'max_participants',
                'room_cover',
                'allow_anonymous',
                'room_mode',
                'scheduled_at',
                'is_ended',
                'allow_mic',
                'allow_questions',
                'allow_donation',
                'created_at',
            ];

            // Eski canlı veritabanlarında bu iki yardımcı alan henüz olmayabilir.
            // Listeleme bu yüzden tamamen 500 vermesin; migration gelene kadar null kabul et.
            foreach (['owner_left_at', 'ended_reason', 'join_window_opened_at'] as $optionalColumn) {
                if (Schema::hasColumn('rooms', $optionalColumn)) {
                    $roomColumns[] = $optionalColumn;
                }
            }

            $query = Room::query()
                ->select($roomColumns)
                ->with(['category:id,title', 'user:id,name,username,avatar_url,profile_image,role']);

            if (!empty($q)) {
                $query->where('room_title', 'like', '%' . $q . '%');
            }

            if (!empty($categoryId)) {
                $query->where('category_id', $categoryId);
            }

            if ($mine) {
                $query->where('user_id', $userId);
            }

            if ($status === 'live') {
                $query->where('is_ended', false);
            } elseif ($status === 'ended') {
                $query->where('is_ended', true);
            } else {
                $query->where('is_ended', false);
            }

            $rooms = $query->latest()->get();
            $liveParticipantCounts = [];

            $shouldCheckLivePresence = $includeCounts || $status !== 'ended';
            if ($shouldCheckLivePresence) {
                $client = $this->makeLivekitClient();
                if ($client) {
                    try {
                        $liveRooms = $client->listRooms()->getRooms();
                        foreach ($liveRooms as $liveRoom) {
                            $roomName = (string) $liveRoom->getName();
                            $count = (int) $liveRoom->getNumParticipants();
                            $liveParticipantCounts[$roomName] = $count;
                            Cache::put('room_count:' . $roomName, $count, now()->addSeconds(20));
                        }
                    } catch (\Throwable $e) {
                        $liveParticipantCounts = [];
                    }
                }
            }

            $expiredOwnerAbsenceIds = $rooms
                ->filter(function ($room) {
                    if ((bool) $room->is_ended || $room->isAwaitingScheduledStart() || $room->isOpenDemoRoom()) return false;
                    if (!$room->owner_left_at) return false;
                    $elapsed = now()->getTimestamp() - $room->owner_left_at->getTimestamp();
                    return $elapsed >= self::OWNER_ABSENCE_TIMEOUT_SECONDS;
                })
                ->pluck('id')
                ->values()
                ->all();

            if (!empty($expiredOwnerAbsenceIds)) {
                Room::query()
                    ->whereIn('id', $expiredOwnerAbsenceIds)
                    ->update([
                        'is_ended' => true,
                        'ended_reason' => 'owner_absent_timeout',
                    ]);

                $rooms = $rooms->map(function ($room) use ($expiredOwnerAbsenceIds) {
                    if (in_array($room->id, $expiredOwnerAbsenceIds, true)) {
                        $room->is_ended = true;
                        $room->ended_reason = 'owner_absent_timeout';
                    }
                    return $room;
                });
            }

            if ($shouldCheckLivePresence) {
                $client = $client ?? $this->makeLivekitClient();
                $rooms = $rooms->map(function ($room) use ($client, $liveParticipantCounts) {
                    if ((bool) $room->is_ended || $room->isAwaitingScheduledStart() || $room->isOpenDemoRoom()) {
                        return $room;
                    }

                    $cachedCount = Cache::get('room_count:' . $room->room_id);
                    $participantCount = (int) ($liveParticipantCounts[$room->room_id] ?? $cachedCount ?? 0);
                    $isPlannedFutureRoom = $room->room_mode === 'planned' && $room->scheduled_at && optional($room->scheduled_at)->isFuture();
                    $isFreshLiveRoom = $room->created_at && $room->created_at->greaterThan(now()->subMinutes(10));
                    $ownerActuallyLeft = $room->owner_left_at !== null;
                    if (!$isPlannedFutureRoom && !$isFreshLiveRoom && $ownerActuallyLeft && $participantCount <= 0) {
                        $this->endRoomBecauseEmpty($room, $client);
                        $room->is_ended = true;
                        $room->ended_reason = 'empty_room';
                    }

                    return $room;
                });
            }

            $rooms = $rooms->filter(function ($room) use ($status, $liveParticipantCounts) {
                if ((bool) $room->is_ended) {
                    return $status === 'ended';
                }

                if ($status === 'ended') {
                    return false;
                }

                $cachedCount = Cache::get('room_count:' . $room->room_id);
                $count = (int) ($liveParticipantCounts[$room->room_id] ?? $cachedCount ?? 0);
                $isPlannedRoom = $room->isAwaitingScheduledStart();
                $isFreshLiveRoom = $room->created_at && $room->created_at->greaterThan(now()->subMinutes(10));

                // Planlanan saat geçmiş olsa bile yönetici odayı başlatana veya
                // iptal edene kadar planlı oda listede kalmalıdır.
                if ($isPlannedRoom) {
                    return $status !== 'live';
                }

                return $room->isOpenDemoRoom() || $count > 0 || $isFreshLiveRoom;
            })->values();

            return $rooms->map(function ($room) use ($includeCounts, $userId, $liveParticipantCounts) {
                $remaining = 0;
                if (!(bool) $room->is_ended && !$room->isDemoRoom() && $room->owner_left_at) {
                    $elapsed = now()->getTimestamp() - $room->owner_left_at->getTimestamp();
                    $remaining = max(0, self::OWNER_ABSENCE_TIMEOUT_SECONDS - max(0, $elapsed));
                }

                $ownerPresent = $remaining === 0;
                $participantCount = null;
                $participantAvatars = [];

                if ($includeCounts && !(bool) $room->is_ended) {
                    $cachedCount = Cache::get('room_count:' . $room->room_id);
                    $participantCount = (int) ($liveParticipantCounts[$room->room_id] ?? $cachedCount ?? 0);
                    $participantAvatars = Cache::get('room_avatars:v2:' . $room->room_id, []);
                }

                $presence = [
                    'participant_count' => $participantCount ?? 0,
                    'participants' => $participantAvatars,
                    'owner_present' => $ownerPresent,
                    'owner_absent_since' => $room->isDemoRoom() ? null : $room->owner_left_at?->toIso8601String(),
                    'owner_absent_remaining_seconds' => $remaining,
                ];

                $presence = $includeCounts ? $presence : [
                    'participant_count' => 0,
                    'participants' => [],
                    'owner_present' => true,
                    'owner_absent_since' => null,
                    'owner_absent_remaining_seconds' => 0,
                ];
                $participantCount = $includeCounts ? $presence['participant_count'] : null;
                $participantAvatars = $includeCounts ? $presence['participants'] : [];

                return [
                    'id' => $room->id,
                    'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    'description' => $room->description,
                    'category_id' => $room->category_id,
                    'category_title' => $room->category?->title,
                    'creator_name' => $room->user?->name,
                    'creator_avatar_url' => $room->user?->avatar_url,
                    'user' => $room->user ? [
                        'id' => $room->user->id,
                        'name' => $room->user->name,
                        'username' => $room->user->username,
                        'profile_image' => $room->user->profile_image ? 'storage/' . $room->user->profile_image : null,
                        'avatar_url' => $room->user->avatar_url,
                    ] : null,
                    'tags' => $this->resolveRoomTagTitles($room->tags ?? []),
                    'max_participants' => $room->max_participants,
                    'room_cover' => $room->room_cover,
                    'allow_anonymous' => (bool) ($room->allow_anonymous ?? false),
                    'room_mode' => $room->room_mode,
                    'scheduled_at' => $room->scheduled_at,
                    'join_window_opened_at' => $room->join_window_opened_at,
                    'allow_mic' => (bool) $room->allow_mic,
                    'allow_questions' => (bool) $room->allow_questions,
                    'allow_donation' => (bool) $room->allow_donation,
                    'is_ended' => (bool) $room->is_ended,
                    'is_demo' => $room->isDemoRoom(),
                    'demo_expires_at' => $room->demoExpiresAt()?->toIso8601String(),
                    'ended_reason' => $room->ended_reason,
                    'participant_count' => $participantCount,
                    'participants' => $participantAvatars,
                    'owner_present' => $presence['owner_present'],
                    'owner_absent_since' => $presence['owner_absent_since'],
                    'owner_absent_remaining_seconds' => $presence['owner_absent_remaining_seconds'],
                    'is_admin' => $room->user_id === $userId,
                    'created_at' => $room->created_at,
                ];
            });
        };

        $ttl = $includeCounts ? now()->addSeconds(5) : now()->addSeconds(10);
        // Reservation changes must be visible even while the room/presence list is cached.
        $rooms = Cache::remember($cacheKey, $ttl, $resolver);
        return response()->json($this->attachReservationCounts(collect($rooms)->filter(fn ($room) => empty($room['is_demo']) || $status === 'ended' || (!empty($room['demo_expires_at']) && \Illuminate\Support\Carbon::parse($room['demo_expires_at'])->isFuture()))->values(), (int) $userId));
    }

    private function attachReservationCounts($rooms, int $userId)
    {
        $counts = collect();
        $mine = collect();
        $ids = $rooms->pluck('id')->filter()->values();
        if ($ids->isNotEmpty() && Schema::hasTable('room_reminders')) {
            $counts = RoomReminder::query()->whereIn('room_id', $ids)
                ->selectRaw('room_id, COUNT(DISTINCT user_id) AS total')
                ->groupBy('room_id')->pluck('total', 'room_id');
            $mine = RoomReminder::query()->whereIn('room_id', $ids)
                ->where('user_id', $userId)->pluck('room_id')->flip();
        }

        return $rooms->map(function ($room) use ($counts, $mine) {
            $count = (int) ($counts[$room['id']] ?? 0);
            $capacity = (int) ($room['max_participants'] ?? 0);
            return array_merge($room, [
                'reserved_count' => $count,
                'my_reservation' => $mine->has($room['id']),
                'is_full' => $capacity > 0 && $count >= $capacity,
            ]);
        })->values();
    }

    public function mine(Request $request)
    {
        return response()->json(
            Room::where('user_id', $request->user()->id)->latest()->get()
        );
    }

    public function plannedMine(Request $request)
    {
        $query = Room::query()
            ->where('user_id', $request->user()->id)
            ->where('room_mode', 'planned')
            ->where('is_ended', false)
            ->with('category:id,title')
            ->orderByRaw('scheduled_at IS NULL')
            ->orderBy('scheduled_at');

        if (Schema::hasTable('room_reminders')) {
            $query->withCount(['reminders as reserved_count']);
        }

        return response()->json(
            $query->get()->map(function (Room $room) {
                return [
                    'id' => $room->id,
                    'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    'description' => $room->description,
                    'category_id' => $room->category_id,
                    'category_title' => $room->category?->title,
                    'tags' => $this->resolveRoomTagTitles($room->tags ?? []),
                    'max_participants' => $room->max_participants,
                    'reserved_count' => (int) ($room->reserved_count ?? 0),
                    'room_cover' => $room->room_cover,
                    'room_mode' => $room->room_mode,
                    'scheduled_at' => $room->scheduled_at,
                    'join_window_opened_at' => $room->join_window_opened_at,
                    'is_ended' => (bool) $room->is_ended,
                    'is_demo' => $room->isDemoRoom(),
                    'demo_expires_at' => $room->demoExpiresAt()?->toIso8601String(),
                    'created_at' => $room->created_at,
                ];
            })->values()
        );
    }

    public function show(Request $request, $roomId)
    {
        $room = Room::with(['category:id,title', 'user:id,name,username,avatar_url,profile_image,role'])
            ->where('room_id', $roomId)
            ->firstOrFail();

        app(\App\Services\DemoLiveRoomService::class)->expire($room);
        $client = $request->boolean('check_owner_presence') ? $this->makeLivekitClient() : null;
        if (!(bool) $room->is_ended && !$room->isAwaitingScheduledStart() && !$room->isOpenDemoRoom()) {
            $presenceSnapshot = $this->refreshRoomOwnerPresence($room, $client);
            $participantCount = (int) ($presenceSnapshot['participant_count'] ?? 0);
            $isFuturePlannedRoom = $room->room_mode === 'planned' && $room->scheduled_at && optional($room->scheduled_at)->isFuture();
            $isFreshLiveRoom = $room->created_at && $room->created_at->greaterThan(now()->subMinutes(10));
            $ownerActuallyLeft = $room->owner_left_at !== null;

            if ($participantCount <= 0 && !$isFuturePlannedRoom && !$isFreshLiveRoom && $ownerActuallyLeft) {
                $this->endRoomBecauseEmpty($room, $client);
            } else {
                $this->syncRoomOwnerAbsenceAndAutoEnd($room, $presenceSnapshot['owner_present'], $client);
            }
            $room->refresh();
        }
        $presence = $this->buildRoomPresencePayload($room, $client);

        $payload = [
            'id' => $room->id,
            'room_id' => $room->room_id,
            'room_title' => $room->room_title,
            'description' => $room->description,
            'category_id' => $room->category_id,
            'user_id' => $room->user_id,
            'user' => $room->user ? [
                'id' => $room->user->id,
                'name' => $room->user->name,
                'username' => $room->user->username,
                'role' => $room->user->role,
                'profile_image' => $room->user->profile_image ? 'storage/' . $room->user->profile_image : null,
                'avatar_url' => $room->user->avatar_url,
            ] : null,
            'tags' => $this->resolveRoomTagTitles($room->tags ?? []),
            'max_participants' => $room->max_participants,
            'room_cover' => $room->room_cover,
            'allow_anonymous' => (bool) ($room->allow_anonymous ?? false),
            'room_mode' => $room->room_mode,
            'scheduled_at' => $room->scheduled_at,
            'join_window_opened_at' => $room->join_window_opened_at,
            'allow_mic' => (bool) $room->allow_mic,
            'allow_questions' => (bool) $room->allow_questions,
            'allow_donation' => (bool) $room->allow_donation,
            'is_ended' => (bool) $room->is_ended,
                    'is_demo' => $room->isDemoRoom(),
                    'demo_expires_at' => $room->demoExpiresAt()?->toIso8601String(),
            'ended_reason' => $room->ended_reason,
            'participant_count' => $presence['participant_count'],
            'participants' => $presence['participants'],
            'owner_present' => $presence['owner_present'],
            'owner_absent_since' => $presence['owner_absent_since'],
            'owner_absent_remaining_seconds' => $presence['owner_absent_remaining_seconds'],
            'is_admin' => $room->user_id === $request->user()->id,
        ];
        return response()->json($this->attachReservationCounts(collect([$payload]), (int) $request->user()->id)->first());
    }

    public function isRoomAdmin(Request $request)
    {
        $user = $request->user();
        return response()->json([
            'is_room_admin' => $this->canCreateRoom($user),
        ]);
    }

    public function muteParticipant(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();
        if ($room->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'identity' => 'required|string|max:255',
        ]);

        $settings = LivekitSetting::first();
        if (!$settings) {
            return response()->json(['message' => 'LiveKit ayarları eksik.'], 422);
        }

        $apiUrl = $this->resolveLivekitApiUrl($settings->ws_url);
        if (!$apiUrl) {
            return response()->json(['message' => 'LiveKit URL geçersiz.'], 422);
        }

        $client = new RoomServiceClient($apiUrl, $settings->api_key, $settings->api_secret);
        $participant = $client->getParticipant($roomId, $data['identity']);
        foreach ($participant->getTracks() as $track) {
            if ($track->getType() === TrackType::AUDIO) {
                $client->mutePublishedTrack($roomId, $data['identity'], $track->getSid(), true);
            }
        }

        return response()->json(['status' => 'ok']);
    }

    public function endRoom(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();
        if ($room->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $room->update(['is_ended' => true, 'ended_reason' => 'ended_by_owner', 'owner_left_at' => null]);

        $settings = LivekitSetting::first();
        if ($settings) {
            $apiUrl = $this->resolveLivekitApiUrl($settings->ws_url);
            if ($apiUrl) {
                try {
                    $client = new RoomServiceClient($apiUrl, $settings->api_key, $settings->api_secret);
                    $client->deleteRoom($roomId);
                } catch (\Throwable $e) {
                    // ignore livekit cleanup errors
                }
            }
        }

        return response()->json(['status' => 'ok']);
    }

    public function ownerPresence(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();
        if ((int) $room->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'present' => 'required|boolean',
        ]);

        if ($data['present']) {
            $room->update(['owner_left_at' => null]);
        } else {
            if ($room->owner_left_at === null) {
                $room->update(['owner_left_at' => now()]);
            }
        }

        return response()->json(['status' => 'ok']);
    }

    public function kickParticipant(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();
        if ($room->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'identity' => 'required|string|max:255',
        ]);

        $settings = LivekitSetting::first();
        if (!$settings) {
            return response()->json(['message' => 'LiveKit ayarları eksik.'], 422);
        }

        $apiUrl = $this->resolveLivekitApiUrl($settings->ws_url);
        if (!$apiUrl) {
            return response()->json(['message' => 'LiveKit URL geçersiz.'], 422);
        }

        $client = new RoomServiceClient($apiUrl, $settings->api_key, $settings->api_secret);
        $client->removeParticipant($roomId, $data['identity']);

        return response()->json(['status' => 'ok']);
    }

    public function invite(Request $request, string $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();
        $inviter = $request->user();

        if ((int) $room->user_id !== (int) $inviter->id) {
            return response()->json(['message' => 'Sadece oda sahibi davet gönderebilir.'], 403);
        }

        $data = $request->validate([
            'user_id' => 'required|integer|exists:users,id',
        ]);

        $target = User::findOrFail((int) $data['user_id']);

        $isFollower = UserFollow::query()
            ->where('follower_id', $target->id)
            ->where('followed_id', $inviter->id)
            ->where('status', 'accepted')
            ->exists();

        if (!$isFollower) {
            return response()->json(['message' => 'Sadece sizi takip eden kişilere davet gönderebilirsiniz.'], 422);
        }

        $roomUrl = 'https://duyona.com/room/' . $room->room_id;
        $title = 'Sohbet odası daveti';
        $body = $inviter->name . ' sizi "' . $room->room_title . '" odasına davet etti.';

        UserNotification::create([
            'user_id' => $target->id,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'room_invite',
                'room_id' => $room->room_id,
                'room_title' => $room->room_title,
                'from_user_id' => $inviter->id,
                'room_url' => $roomUrl,
            ],
            'is_read' => false,
        ]);

        $this->sendPushToUser($target->id, $title, $body, [
            'type' => 'room_invite',
            'room_id' => $room->room_id,
            'room_url' => $roomUrl,
        ]);

        return response()->json([
            'status' => 'sent',
            'room_url' => $roomUrl,
        ]);
    }




public function requestJoin(Request $request, string $roomId)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    app(\App\Services\DemoLiveRoomService::class)->expire($room);
    $requester = $request->user();

    if ((int) $room->user_id === (int) $requester->id) {
        return response()->json(['message' => 'Oda sahibi zaten doğrudan katılabilir.'], 422);
    }

    if ((bool) $room->is_ended) {
        return response()->json(['message' => 'Bu oda artık aktif değil.'], 422);
    }

    if ($room->room_mode === 'planned' && !$room->join_window_opened_at) {
        return response()->json(['message' => 'Bu planlı oda henüz katılıma açılmadı.'], 422);
    }

    $data = $request->validate([
        'is_anonymous' => 'nullable|boolean',
    ]);

    $joinRequest = RoomJoinRequest::query()->updateOrCreate(
        [
            'room_id' => $room->id,
            'requester_id' => $requester->id,
        ],
        [
            'status' => 'pending',
            'is_anonymous' => (bool) ($data['is_anonymous'] ?? false),
            'approved_at' => null,
            'rejected_at' => null,
        ]
    );

    $title = 'Yeni katılım isteği';
    $body = $requester->name . ' "' . $room->room_title . '" odasına katılmak istiyor.';
    $notificationData = [
        'type' => 'room_join_request',
        'room_id' => $room->room_id,
        'room_title' => $room->room_title,
        'request_id' => $joinRequest->id,
        'requester_id' => $requester->id,
        'requester_name' => $requester->name,
    ];

    UserNotification::create([
        'user_id' => $room->user_id,
        'title' => $title,
        'body' => $body,
        'data' => [...$notificationData, 'is_anonymous' => $joinRequest->is_anonymous],
        'is_read' => false,
    ]);

    defer(function () use ($room, $joinRequest) {
        $pendingRequest = $joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url']);
        if (!$pendingRequest || $pendingRequest->status !== 'pending') {
            return;
        }
        $this->publishAbly(
            'room:join:' . $room->room_id,
            'join_request.created',
            $this->formatJoinRequestPayload($pendingRequest)
        );
    });
    defer(fn () => $this->sendPushToUser($room->user_id, $title, $body, $notificationData, true));

    return response()->json([
        'status' => $joinRequest->status,
        'request_id' => $joinRequest->id,
        'requested_at' => optional($joinRequest->updated_at)->toIso8601String(),
    ], 202);
}

public function joinRequests(Request $request, string $roomId)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    if ((int) $room->user_id !== (int) $request->user()->id) {
        return response()->json(['message' => 'Yetkiniz yok.'], 403);
    }

    $requests = RoomJoinRequest::query()
        ->with(['requester:id,name,username,profile_image,avatar_url'])
        ->where('room_id', $room->id)
        ->where('status', 'pending')
        ->latest()
        ->get()
        ->map(fn (RoomJoinRequest $joinRequest) => $this->formatJoinRequestPayload($joinRequest))
        ->values();

    return response()->json([
        'data' => $requests,
        'anonymous_participant_ids' => $this->approvedAnonymousParticipantIds($room),
    ]);
}

public function joinRequestStatus(Request $request, string $roomId)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    $query = RoomJoinRequest::query()->where('room_id', $room->id);

    if ($request->filled('request_id')) {
        $query->where('id', (int) $request->input('request_id'));
    } else {
        $query->where('requester_id', $request->user()->id);
    }

    $joinRequest = $query->latest()->firstOrFail();

    if (
        (int) $joinRequest->requester_id !== (int) $request->user()->id &&
        (int) $room->user_id !== (int) $request->user()->id
    ) {
        return response()->json(['message' => 'Yetkiniz yok.'], 403);
    }

    return response()->json([
        'id' => $joinRequest->id,
        'status' => $joinRequest->status,
        'room_id' => $room->room_id,
        'room_is_ended' => (bool) $room->is_ended,
        'is_anonymous' => (bool) $joinRequest->is_anonymous,
        'requested_at' => optional($joinRequest->created_at)->toIso8601String(),
        'approved_at' => optional($joinRequest->approved_at)->toIso8601String(),
        'rejected_at' => optional($joinRequest->rejected_at)->toIso8601String(),
    ]);
}

public function approveJoinRequest(Request $request, string $roomId, RoomJoinRequest $joinRequest)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    if ((int) $room->user_id !== (int) $request->user()->id) {
        return response()->json(['message' => 'Yetkiniz yok.'], 403);
    }
    if ((int) $joinRequest->room_id !== (int) $room->id) {
        return response()->json(['message' => 'İstek bu odaya ait değil.'], 422);
    }

    $joinRequest->update([
        'status' => 'approved',
        'approved_at' => now(),
        'rejected_at' => null,
    ]);
    Cache::forget('room_avatars:v2:' . $room->room_id);

    if ($room->max_participants) {
        $approvedCount=RoomJoinRequest::query()->where('room_id',$room->id)->where('status','approved')->count();
        if (max(0,(int)$room->max_participants-$approvedCount) === 3) {
            $this->notifyInterestedRoomUsers($room,'room_capacity_low','Son 3 yer kaldı',$room->room_title.' sohbetinde son 3 yer kaldı.');
        }
    }

    $approvedPayload = $this->formatJoinRequestPayload($joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url']));
    $this->publishAbly('room:join:' . $room->room_id, 'join_request.approved', $approvedPayload);
    $this->publishAbly('room:user:' . $joinRequest->requester_id, 'join_request.approved', [
        'room_id' => $room->room_id,
        'room_title' => $room->room_title,
        'request_id' => $joinRequest->id,
        'status' => 'approved',
        'is_anonymous' => (bool) $joinRequest->is_anonymous,
    ]);

    return response()->json([
        'status' => 'approved',
        'is_anonymous' => (bool) $joinRequest->is_anonymous,
        'request' => $this->formatJoinRequestPayload($joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url'])),
    ]);
}


public function cancelJoinRequest(Request $request, string $roomId, RoomJoinRequest $joinRequest)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    if ((int) $joinRequest->room_id !== (int) $room->id) {
        return response()->json(['message' => 'İstek bu odaya ait değil.'], 422);
    }
    if ((int) $joinRequest->requester_id !== (int) $request->user()->id) {
        return response()->json(['message' => 'Yetkiniz yok.'], 403);
    }

    $wasApproved=$joinRequest->status === 'approved';
    $requestData = $this->formatJoinRequestPayload($joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url']));
    $joinRequest->delete();
    RoomReminder::query()->where('room_id',$room->id)->where('user_id',$request->user()->id)->delete();

    if ($wasApproved) {
        $this->notifyInterestedRoomUsers($room,'room_spot_opened','Yeni bir yer açıldı',$room->room_title.' sohbetinde iptal nedeniyle yeni bir yer açıldı.');
    }

    $this->publishAbly('room:join:' . $room->room_id, 'join_request.cancelled', [
        'request_id' => $requestData['request_id'] ?? null,
        'requester_id' => $requestData['requester_id'] ?? null,
        'room_id' => $room->room_id,
        'status' => 'cancelled',
    ]);

    return response()->json([
        'status' => 'cancelled',
        'request' => $requestData,
    ]);
}

public function rejectJoinRequest(Request $request, string $roomId, RoomJoinRequest $joinRequest)
{
    $room = Room::where('room_id', $roomId)->firstOrFail();
    if ((int) $room->user_id !== (int) $request->user()->id) {
        return response()->json(['message' => 'Yetkiniz yok.'], 403);
    }
    if ((int) $joinRequest->room_id !== (int) $room->id) {
        return response()->json(['message' => 'İstek bu odaya ait değil.'], 422);
    }

    $joinRequest->update([
        'status' => 'rejected',
        'rejected_at' => now(),
        'approved_at' => null,
    ]);

    $title = 'Katılım isteğin reddedildi';
    $body = '"' . $room->room_title . '" odasına katılım isteğin reddedildi.';

    UserNotification::create([
        'user_id' => $joinRequest->requester_id,
        'title' => $title,
        'body' => $body,
        'data' => [
            'type' => 'room_join_request_rejected',
            'room_id' => $room->room_id,
            'room_title' => $room->room_title,
            'request_id' => $joinRequest->id,
        ],
        'is_read' => false,
    ]);

    $this->sendPushToUser($joinRequest->requester_id, $title, $body, [
        'type' => 'room_join_request_rejected',
        'room_id' => $room->room_id,
        'room_title' => $room->room_title,
        'request_id' => $joinRequest->id,
    ], true);

    $rejectedPayload = $this->formatJoinRequestPayload($joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url']));
    $this->publishAbly('room:join:' . $room->room_id, 'join_request.rejected', $rejectedPayload);
    $this->publishAbly('room:user:' . $joinRequest->requester_id, 'join_request.rejected', [
        'room_id' => $room->room_id,
        'room_title' => $room->room_title,
        'request_id' => $joinRequest->id,
        'status' => 'rejected',
    ]);

    return response()->json([
        'status' => 'rejected',
        'request' => $this->formatJoinRequestPayload($joinRequest->fresh(['requester:id,name,username,profile_image,avatar_url'])),
    ]);
}

private function formatJoinRequestPayload(RoomJoinRequest $joinRequest): array
{
    $requester = $joinRequest->requester;

    return [
        'id' => $joinRequest->id,
        'request_id' => $joinRequest->id,
        'status' => $joinRequest->status,
        'is_anonymous' => (bool) $joinRequest->is_anonymous,
        'requested_at' => optional($joinRequest->created_at)->toIso8601String(),
        'requester_id' => $requester?->id,
        'requester_name' => $requester?->name,
        'name' => $requester?->name,
        'username' => $requester?->username ?: $requester?->name,
        'profile_image' => $requester?->profile_image ? 'storage/' . ltrim($requester->profile_image, '/') : null,
        'avatar_url' => $requester?->avatar_url,
    ];
}

    private function makeLivekitClient(): ?RoomServiceClient
    {
        $settings = LivekitSetting::first();
        if (!$settings) {
            return null;
        }

        $apiUrl = $this->resolveLivekitApiUrl($settings->ws_url);
        if (!$apiUrl) {
            return null;
        }

        try {
            return new RoomServiceClient($apiUrl, $settings->api_key, $settings->api_secret);
        } catch (\Throwable $e) {
            return null;
        }
    }

    private function refreshRoomOwnerPresence(Room $room, ?RoomServiceClient $client): array
    {
        $countKey = 'room_count:' . $room->room_id;
        $avatarsKey = 'room_avatars:v2:' . $room->room_id;

        if (!$client || (bool) $room->is_ended) {
            return [
                'owner_present' => true,
                'participant_count' => (int) Cache::get($countKey, 0),
                'participants' => Cache::get($avatarsKey, []),
            ];
        }

        try {
            $participants = $client->listParticipants($room->room_id)->getParticipants();
            $participantCount = count($participants);
            $ownerPresent = collect($participants)->contains(function ($participant) use ($room) {
                $identity = method_exists($participant, 'getIdentity') ? (string) $participant->getIdentity() : null;
                return $identity !== null && $identity === (string) $room->user_id;
            });

            $avatars = $this->extractParticipantAvatars($participants, $this->approvedAnonymousParticipantIds($room));

            Cache::put($countKey, $participantCount, now()->addSeconds(20));
            Cache::put($avatarsKey, $avatars, now()->addSeconds(20));

            return [
                'owner_present' => (bool) $ownerPresent,
                'participant_count' => (int) $participantCount,
                'participants' => $avatars,
            ];
        } catch (\Throwable $e) {
            return [
                'owner_present' => true,
                'participant_count' => (int) Cache::get($countKey, 0),
                'participants' => Cache::get($avatarsKey, []),
            ];
        }
    }

    private function syncRoomOwnerAbsenceAndAutoEnd(Room $room, bool $ownerPresent, ?RoomServiceClient $client): void
    {
        if ((bool) $room->is_ended || $room->isAwaitingScheduledStart() || $room->isOpenDemoRoom()) {
            return;
        }

        if ($ownerPresent) {
            if ($room->owner_left_at !== null) {
                $room->owner_left_at = null;
                $room->save();
            }
            return;
        }

        if ($room->owner_left_at === null) {
            $room->owner_left_at = now();
            $room->save();
            return;
        }

        $elapsed = now()->getTimestamp() - $room->owner_left_at->getTimestamp();
        if ($elapsed < self::OWNER_ABSENCE_TIMEOUT_SECONDS) {
            return;
        }

        $room->is_ended = true;
        $room->ended_reason = 'owner_absent_timeout';
        $room->save();

        if ($client) {
            try {
                $client->deleteRoom($room->room_id);
            } catch (\Throwable $e) {
                // ignore livekit cleanup errors
            }
        }

        Cache::forget('room_count:' . $room->room_id);
        Cache::forget('room_avatars:v2:' . $room->room_id);
    }

    private function endRoomBecauseEmpty(Room $room, ?RoomServiceClient $client): void
    {
        if ((bool) $room->is_ended || $room->isAwaitingScheduledStart() || $room->isOpenDemoRoom()) {
            return;
        }

        $room->is_ended = true;
        $room->ended_reason = 'empty_room';
        $room->owner_left_at = null;
        $room->save();

        if ($client) {
            try {
                $client->deleteRoom($room->room_id);
            } catch (\Throwable $e) {
                // ignore livekit cleanup errors
            }
        }

        Cache::forget('room_count:' . $room->room_id);
        Cache::forget('room_avatars:v2:' . $room->room_id);
    }

    private function buildRoomPresencePayload(Room $room, ?RoomServiceClient $client, ?array $snapshot = null): array
    {
        $snapshot = $snapshot ?? $this->refreshRoomOwnerPresence($room, $client);

        $remaining = 0;
        if (!(bool) $room->is_ended && !$room->isDemoRoom() && !$snapshot['owner_present'] && $room->owner_left_at) {
            $elapsed = now()->getTimestamp() - $room->owner_left_at->getTimestamp();
            $remaining = max(0, self::OWNER_ABSENCE_TIMEOUT_SECONDS - max(0, $elapsed));
        }

        return [
            'participant_count' => (int) ($snapshot['participant_count'] ?? 0),
            'participants' => $snapshot['participants'] ?? [],
            'owner_present' => (bool) ($snapshot['owner_present'] ?? true),
            'owner_absent_since' => $room->isDemoRoom() ? null : $room->owner_left_at?->toIso8601String(),
            'owner_absent_remaining_seconds' => $remaining,
        ];
    }

    private function resolveLivekitApiUrl(?string $wsUrl): ?string
    {
        if (!$wsUrl) {
            return null;
        }

        if (str_starts_with($wsUrl, 'wss://')) {
            return 'https://' . substr($wsUrl, 6);
        }

        if (str_starts_with($wsUrl, 'ws://')) {
            return 'http://' . substr($wsUrl, 5);
        }

        if (str_starts_with($wsUrl, 'https://') || str_starts_with($wsUrl, 'http://')) {
            return $wsUrl;
        }

        return null;
    }


    private function approvedAnonymousParticipantIds(Room $room): array
    {
        return RoomJoinRequest::query()
            ->where('room_id', $room->id)
            ->where('status', 'approved')
            ->where('is_anonymous', true)
            ->pluck('requester_id')
            ->all();
    }

    private function extractParticipantAvatars(array $participants, array $anonymousParticipantIds = []): array
    {
        $avatars = [];
        $missingUserIds = [];
        $anonymousIdentities = array_fill_keys($anonymousParticipantIds, true);

        foreach ($participants as $participant) {
            $identity = method_exists($participant, 'getIdentity') ? (string) $participant->getIdentity() : null;
            $metadataRaw = method_exists($participant, 'getMetadata') ? $participant->getMetadata() : null;
            $metadata = [];

            if (is_string($metadataRaw) && $metadataRaw !== '') {
                $decoded = json_decode($metadataRaw, true);
                if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                    $metadata = $decoded;
                }
            }

            $name = method_exists($participant, 'getName') ? $participant->getName() : '';
            if (($identity !== null && isset($anonymousIdentities[$identity]))
                || in_array($metadata['is_anonymous'] ?? false, [true, 1, '1'], true)
                || strcasecmp(trim((string) $name), 'Rumuz') === 0) {
                $avatars[] = [
                    'id' => ctype_digit((string) $identity) ? (int) $identity : null,
                    'name' => 'Rumuz',
                    'is_anonymous' => true,
                    'profile_image' => null,
                    'avatar_url' => null,
                ];
                continue;
            }

            $profileImage = $metadata['profile_image'] ?? null;
            $avatarUrl = $metadata['avatar_url'] ?? null;

            if ($profileImage || $avatarUrl) {
                $avatars[] = [
                    'id' => ctype_digit((string) $identity) ? (int) $identity : null,
                    'profile_image' => $this->toAbsoluteMediaUrl($profileImage),
                    'avatar_url' => $this->toAbsoluteMediaUrl($avatarUrl),
                ];
                continue;
            }

            if ($identity !== null && ctype_digit((string) $identity)) {
                $missingUserIds[] = (int) $identity;
            }
        }

        $missingUserIds = array_values(array_unique($missingUserIds));
        if (!empty($missingUserIds)) {
            $users = User::query()->whereIn('id', $missingUserIds)->get(['id', 'profile_image', 'avatar_url']);
            foreach ($users as $user) {
                $avatars[] = [
                    'id' => $user->id,
                    'profile_image' => $user->profile_image ? $this->toAbsoluteMediaUrl('storage/' . ltrim($user->profile_image, '/')) : null,
                    'avatar_url' => $this->toAbsoluteMediaUrl($user->avatar_url),
                ];
            }
        }

        return array_values(array_slice($avatars, 0, 8));
    }

    private function toAbsoluteMediaUrl(?string $value): ?string
    {
        if (!$value) {
            return null;
        }

        if (preg_match('#^https?://#i', $value)) {
            return $value;
        }

        return url('/' . ltrim($value, '/'));
    }

    private function notifyCategoryReminderSubscribers(Room $room, User $creator): void
    {
        $subscriberQuery = RoomCategoryReminderPreference::query()
            ->where('category_id', $room->category_id)
            ->where('user_id', '!=', $creator->id);

        $roomTagIds = collect($room->tags ?? [])
            ->map(fn ($value) => is_numeric($value) ? (int) $value : null)
            ->filter()
            ->values()
            ->all();

        $subscribers = $subscriberQuery->get();
        if ($subscribers->isEmpty()) {
            return;
        }

        $categoryTitle = $room->category?->title ?: 'Sohbet';
        $roomUrl = 'https://duyona.com/room/' . $room->room_id;
        $title = $categoryTitle . ' kategorisinde yeni oda';
        $body = $creator->name . ' "' . $room->room_title . '" odasını açtı.';

        foreach ($subscribers as $subscriber) {
            $preferenceTagIds = collect($subscriber->tag_ids ?? [])
                ->map(fn ($value) => is_numeric($value) ? (int) $value : null)
                ->filter()
                ->values()
                ->all();

            if (!empty($preferenceTagIds) && empty(array_intersect($preferenceTagIds, $roomTagIds))) {
                continue;
            }

            UserNotification::create([
                'user_id' => $subscriber->user_id,
                'title' => $title,
                'body' => $body,
                'data' => [
                    'type' => 'room_category_opened',
                    'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    'category_id' => $room->category_id,
                    'category_title' => $categoryTitle,
                    'room_url' => $roomUrl,
                    'from_user_id' => $creator->id,
                ],
                'is_read' => false,
            ]);

            $this->sendPushToUser($subscriber->user_id, $title, $body, [
                'type' => 'room_category_opened',
                'room_id' => $room->room_id,
                'room_title' => $room->room_title,
                'category_id' => $room->category_id,
                'category_title' => $categoryTitle,
                'room_url' => $roomUrl,
            ], true);
        }
    }

    private function notifyFollowersForScheduledRoom(Room $room, User $creator): void
    {
        // Sohbet odasi tarafinda yalnizca kategori hatirlaticisi bildirimi kullaniliyor.
        return;
    }

    private function notifyRoomReminderUsersOpened(Room $room): void
    {
        $this->notifyRoomUsers($room, 'room_started', 'Grup sohbeti başladı', $room->room_title.' başladı. Şimdi katılabilirsin.');
    }

    private function notifyRoomReminderUsersCancelled(Room $room, User $creator): void
    {
        $this->notifyRoomUsers($room, 'room_cancelled', 'Grup sohbeti iptal edildi', $room->room_title.' iptal edildi.');
    }

    private function notifyRoomUsers(Room $room, string $type, string $title, string $body): void
    {
        $userIds = RoomReminder::query()->where('room_id',$room->id)->pluck('user_id')
            ->merge(RoomJoinRequest::query()->where('room_id',$room->id)->where('status','approved')->pluck('requester_id'))
            ->unique();
        foreach ($userIds as $userId) {
            app(ExpoPushService::class)->createNotification((int)$userId,$title,$body,[
                'type'=>$type,'room_id'=>$room->room_id,'room_title'=>$room->room_title,
            ],true,[
                'category'=>'room_reminder','critical'=>true,
                'dedupe_key'=>"{$type}:{$room->id}:{$userId}",'channelId'=>'reminders',
            ]);
        }
    }

    private function notifyInterestedRoomUsers(Room $room, string $type, string $title, string $body): void
    {
        $approved=RoomJoinRequest::query()->where('room_id',$room->id)->where('status','approved')->pluck('requester_id');
        RoomReminder::query()->where('room_id',$room->id)->whereNotIn('user_id',$approved)->pluck('user_id')->each(function($userId) use($room,$type,$title,$body){
            app(ExpoPushService::class)->createNotification((int)$userId,$title,$body,[
                'type'=>$type,'room_id'=>$room->room_id,'room_title'=>$room->room_title,
            ],true,['category'=>'room','dedupe_key'=>"{$type}:{$room->id}:{$userId}"]);
        });
    }

    private function notifyRoomRescheduled(Room $room): void
    {
        $this->notifyRoomUsers($room,'room_rescheduled','Sohbet saati güncellendi',$room->room_title.' için yeni saati kontrol edebilirsin.');
    }

    private function resolveRoomTagTitles($rawTags): array
    {
        if (!is_array($rawTags) || empty($rawTags)) {
            return [];
        }

        $tagIds = collect($rawTags)
            ->map(function ($value) {
                if (is_array($value)) {
                    return $value['id'] ?? null;
                }

                if (is_object($value)) {
                    return $value->id ?? null;
                }

                return is_numeric($value) ? (int) $value : null;
            })
            ->filter()
            ->values()
            ->all();

        $titleMap = !empty($tagIds)
            ? RoomTag::query()
                ->whereIn('id', $tagIds)
                ->pluck('title', 'id')
                ->all()
            : [];

        return collect($rawTags)
            ->map(function ($value) use ($titleMap) {
                if (is_string($value) && trim($value) !== '' && !is_numeric($value)) {
                    return trim($value);
                }

                if (is_array($value)) {
                    return $value['title'] ?? $value['name'] ?? ($titleMap[(int) ($value['id'] ?? 0)] ?? null);
                }

                if (is_object($value)) {
                    return $value->title ?? $value->name ?? ($titleMap[(int) ($value->id ?? 0)] ?? null);
                }

                return $titleMap[(int) $value] ?? null;
            })
            ->filter(fn ($value) => is_string($value) && trim($value) !== '')
            ->map(fn ($value) => trim($value))
            ->unique()
            ->values()
            ->all();
    }

    public function questions(Request $request, string $roomId)
    {
        $room = Room::query()->where('room_id', $roomId)->firstOrFail();
        abort_unless((int) $room->user_id === (int) $request->user()->id, 403);
        $data = $request->validate(['after_id' => ['nullable', 'integer', 'min:0']]);
        $questions = RoomQuestion::query()->where('room_id', $room->id)
            ->where('id', '>', $data['after_id'] ?? 0)
            ->orderBy('id')
            ->limit(100)
            ->get()
            ->map(fn (RoomQuestion $question) => $this->questionPayload($question));

        return response()->json(['questions' => $questions])
            ->header('Cache-Control', 'private, no-store');
    }

    public function sendQuestion(Request $request, string $roomId)
    {
        $data = $request->validate([
            'question' => ['required', 'string', 'max:1000'],
            'client_question_id' => ['required', 'string', 'max:80', 'regex:/^[a-zA-Z0-9_-]+$/'],
        ]);
        $room = Room::query()->where('room_id', $roomId)->firstOrFail();
        if ($room->is_ended || $room->isAwaitingScheduledStart()) {
            return response()->json(['message' => 'Bu sohbet odası soru almıyor.'], 422);
        }

        $user = $request->user();
        abort_if($user->is_banned || $user->is_suspended, 403);
        $join = RoomJoinRequest::query()
            ->where('room_id', $room->id)
            ->where('requester_id', $user->id)
            ->where('status', 'approved')
            ->first();
        if (!$join) {
            return response()->json(['message' => 'Soru göndermek için odaya katılmalısın.'], 403);
        }

        $question = RoomQuestion::query()->firstOrCreate([
            'room_id' => $room->id,
            'user_id' => $user->id,
            'client_question_id' => $data['client_question_id'],
        ], [
            'question' => trim($data['question']),
            'sender_name' => $join->is_anonymous ? 'Rumuz' : ($user->name ?: $user->username ?: 'Katılımcı'),
        ]);

        return response()->json(
            [...$this->questionPayload($question), 'userId' => $user->id],
            $question->wasRecentlyCreated ? 201 : 200,
        );
    }

    private function questionPayload(RoomQuestion $question): array
    {
        return [
            'id' => $question->id,
            'question' => $question->question,
            'sender' => $question->sender_name,
            'created_at' => $question->created_at->toIso8601String(),
        ];
    }

    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) {
            return;
        }

        $parts = explode(':', $key, 2);
        if (count($parts) !== 2) {
            return;
        }

        [$keyName, $keySecret] = $parts;

        try {
            Http::asJson()
                ->withBasicAuth(trim($keyName), trim($keySecret))
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => $name,
                    'data' => $data,
                ])
                ->throwIfServerError();
        } catch (\Throwable $e) {
            // Realtime fallback only; ignore publish failures.
        }
    }

    public function hostStartPlannedRoom(Request $request, string $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        if ((int) $room->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($room->room_mode !== 'planned' || !$room->scheduled_at || (bool) $room->is_ended) {
            return response()->json(['message' => 'Bu oda icin bu islem su an yapilamaz.'], 422);
        }

        $scheduledAt = now()->parse($room->scheduled_at);
        if ($scheduledAt->gt(now()->copy()->addMinutes(5))) {
            return response()->json(['message' => 'Sohbet odasina katilmak icin henüz erken.'], 422);
        }

        if (!$room->join_window_opened_at) {
            $room->forceFill(['join_window_opened_at' => now()])->save();
            $this->notifyRoomReminderUsersOpened($room);
        }

        return response()->json([
            'status' => 'opened',
            'room_id' => $room->room_id,
            'join_window_opened_at' => optional($room->fresh()->join_window_opened_at)?->toIso8601String(),
        ]);
    }

    public function cancelPlannedRoom(Request $request, string $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        if ((int) $room->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($room->room_mode !== 'planned' || (bool) $room->is_ended) {
            return response()->json(['message' => 'Bu oda zaten kapatılmış.'], 422);
        }

        $deletedRoomId = $room->room_id;

        $this->notifyRoomReminderUsersCancelled($room, $request->user());

        RoomJoinRequest::query()->where('room_id', $room->id)->delete();
        RoomReminder::query()->where('room_id', $room->id)->delete();

        $room->delete();

        return response()->json([
            'status' => 'cancelled',
            'room_id' => $deletedRoomId,
        ]);
    }

    public function update(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        if ($room->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Bu odayı düzenleme yetkiniz yok.'], 403);
        }

        $tagsInput = $request->input('tags', []);
        if (is_string($tagsInput)) {
            $decoded = json_decode($tagsInput, true);
            if (json_last_error() === JSON_ERROR_NONE) {
                $tagsInput = $decoded;
            }
        }
        if (!is_array($tagsInput)) {
            $tagsInput = [];
        }
        $request->merge(['tags' => $tagsInput]);

        $data = $request->validate([
            'room_title' => 'sometimes|required|string|max:255',
            'description' => 'sometimes|required|string',
            'category_id' => 'sometimes|required|integer',
            'tags' => 'nullable|array',
            'max_participants' => 'nullable|integer|min:1',
            'capacity' => 'nullable|integer|min:1',
            'allow_anonymous' => 'nullable|boolean',
            'room_mode' => 'nullable|string|max:20',
            'scheduled_at' => 'nullable|date',
            'allow_mic' => 'nullable|boolean',
            'allow_questions' => 'nullable|boolean',
            'allow_donation' => 'nullable|boolean',
            'cover_image' => 'nullable|file|mimes:jpg,jpeg,png,webp|max:10240',
        ]);

        $coverFile = $request->file('cover_image');
        if ($coverFile) {
            // Delete old cover if exists
            if ($room->room_cover && !str_starts_with($room->room_cover, 'preset:')) {
                $oldPath = str_replace('storage/', '', $room->room_cover);
                Storage::disk('public')->delete($oldPath);
            }
            $stored = $coverFile->store('room_covers', 'public');
            $data['room_cover'] = $stored ? ('storage/' . ltrim($stored, '/')) : null;
        }
        unset($data['cover_image']);

        if (isset($data['capacity'])) {
            $data['max_participants'] = $data['capacity'];
            unset($data['capacity']);
        }

        $previousScheduledAt = optional($room->scheduled_at)?->toIso8601String();
        $room->update($data);
        $room->loadMissing(['category:id,title', 'user:id,name,username,avatar_url,profile_image']);

        if (array_key_exists('scheduled_at',$data) && $previousScheduledAt !== optional($room->scheduled_at)?->toIso8601String()) {
            $this->notifyRoomRescheduled($room);
        }

        return response()->json($room);
    }

    public function destroy(Request $request, $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        if ($room->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Bu odayı silme yetkiniz yok.'], 403);
        }

        // Delete cover image from storage
        if ($room->room_cover && !str_starts_with($room->room_cover, 'preset:')) {
            $coverPath = str_replace('storage/', '', $room->room_cover);
            Storage::disk('public')->delete($coverPath);
        }

        $room->delete();

        return response()->json(['message' => 'Oda başarıyla silindi.']);
    }

    public function sendReminderPushToUser(int $userId, string $title, string $body, array $data = []): void
    {
        $this->sendPushToUser($userId, $title, $body, $data, true, [
            'channelId' => 'reminders',
        ]);
    }

    private function sendPushToUser(int $userId, string $title, string $body, array $data = [], bool $includeActiveDevices = false, array $options = []): void
    {
        $type = strtolower((string) ($data['type'] ?? ''));
        $category = str_contains($type, 'reminder') || str_contains($type, 'starting') ? 'room_reminder' : 'room';
        if (!app(\App\Services\NotificationPolicyService::class)->allows($userId, $category, null, $category === 'room_reminder')) return;
        $query = UserDeviceToken::where('user_id', $userId);

        if (!$includeActiveDevices) {
            $query->where(function ($q) {
                $q->whereNull('app_state')
                    ->orWhere('app_state', '!=', 'active')
                    ->orWhereNull('last_active_at')
                    ->orWhere('last_active_at', '<', now()->subSeconds(90));
            });
        }

        $tokens = $query->pluck('expo_push_token')
            ->filter()
            ->unique()
            ->values()
            ->all();

        if (count($tokens) === 0) {
            return;
        }

        $messages = array_map(fn ($token) => array_filter([
            'to' => $token,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'sound' => 'default',
            'priority' => 'high',
            'categoryId' => $options['categoryId'] ?? null,
            'channelId' => $options['channelId'] ?? null,
        ], fn ($value) => $value !== null), $tokens);

        try {
            app(\App\Services\ExpoPushService::class)->dispatchMessages($messages);
        } catch (\Throwable $e) {
            // Bildirim DB'de kayıtlı, push hatasını sessiz geç.
        }
    }
}
