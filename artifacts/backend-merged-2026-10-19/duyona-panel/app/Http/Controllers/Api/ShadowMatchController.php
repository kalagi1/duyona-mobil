<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ShadowMatchUsage;
use App\Models\UserBlock;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Contracts\Cache\LockTimeoutException;

class ShadowMatchController extends Controller
{
    private const QUEUE_KEY = 'shadow:queue';
    private const LOCK_KEY = 'shadow:match:lock';
    private const QUEUE_TTL_SECONDS = 180;
    private const STALE_AFTER_SECONDS = 120;
    private const PENDING_TTL_SECONDS = 300;
    private const DAILY_MATCH_LIMIT = 3;

    private function usersBlockedEachOther(int $firstUserId, int $secondUserId): bool
    {
        return UserBlock::query()
            ->where(function ($query) use ($firstUserId, $secondUserId) {
                $query
                    ->where('blocker_id', $firstUserId)
                    ->where('blocked_user_id', $secondUserId);
            })
            ->orWhere(function ($query) use ($firstUserId, $secondUserId) {
                $query
                    ->where('blocker_id', $secondUserId)
                    ->where('blocked_user_id', $firstUserId);
            })
            ->exists();
    }

    public function status(Request $request)
    {
        $user = $request->user();
        $pendingMatch = $this->getPendingMatch($user->id);

        if ($pendingMatch) {
            return response()->json([
                'status' => 'matched',
                ...$pendingMatch,
            ]);
        }

        $lock = Cache::lock(self::LOCK_KEY, 5);
        try {
            $result = $lock->block(3, function () use ($user) {
                $queue = $this->sanitizeQueue(Cache::get(self::QUEUE_KEY, []));
                $wasQueued = $this->queueContainsUser($queue, $user->id);

                if ($wasQueued) {
                    $matchResult = $this->attemptMatchFromQueue($user, $queue);
                    $this->storeQueue($matchResult['queue']);

                    if ($matchResult['payload']) {
                        return [
                            'status' => 'matched',
                            ...$matchResult['payload'],
                        ];
                    }
                } else {
                    $this->storeQueue($queue);
                }

                return null;
            });
            if (is_array($result)) {
                return response()->json($result);
            }
        } catch (LockTimeoutException) {
            // fall through and return usage payload
        }

        return response()->json($this->buildUsagePayload($user));
    }

    public function request(Request $request)
    {
        $user = $request->user();
        $pendingMatch = $this->getPendingMatch($user->id);
        if ($pendingMatch) {
            return response()->json([
                'status' => 'matched',
                ...$pendingMatch,
            ]);
        }

        $usage = $this->usageSummary($user);

        if (!$usage['is_unlimited'] && $usage['remaining_count'] <= 0) {
            return response()->json([
                'status' => 'limit_reached',
                'message' => 'Bugünlük gölge sohbet eşleşme hakkın doldu.',
                ...$usage,
            ], 429);
        }

        $lock = Cache::lock(self::LOCK_KEY, 5);
        try {
            return $lock->block(3, function () use ($user) {
                $queue = $this->sanitizeQueue(Cache::get(self::QUEUE_KEY, []));
                $result = $this->attemptMatchFromQueue($user, $queue);
                if ($result['payload']) {
                    $this->storeQueue($result['queue']);
                    return response()->json([
                        'status' => 'matched',
                        ...$result['payload'],
                    ]);
                }

                $queue = $this->enqueueUser($queue, $user->id);
                $this->storeQueue($queue);

                return response()->json([
                    'status' => 'queued',
                    'message' => 'Eşleşme kuyruğuna eklendi.',
                    ...$this->usageSummary($user),
                ]);
            });
        } catch (LockTimeoutException) {
            return response()->json([
                'status' => 'busy',
                'message' => 'Eşleşme sistemi meşgul, lütfen tekrar deneyin.',
                ...$usage,
            ], 429);
        }
    }

    public function cancel(Request $request)
    {
        $user = $request->user();

        $lock = Cache::lock(self::LOCK_KEY, 5);
        try {
            return $lock->block(3, function () use ($user) {
                $this->forgetPendingMatchPair($user->id);

                $queue = $this->sanitizeQueue(Cache::get(self::QUEUE_KEY, []));
                $queue = $this->removeUserFromQueue($queue, $user->id);
                $this->storeQueue($queue);

                return response()->json([
                    'status' => 'cancelled',
                    ...$this->usageSummary($user),
                ]);
            });
        } catch (LockTimeoutException) {
            return response()->json([
                'status' => 'busy',
                'message' => 'Eşleşme sistemi meşgul, lütfen tekrar deneyin.',
                ...$this->usageSummary($user),
            ], 429);
        }
    }

    private function pendingMatchKey(int $userId): string
    {
        return 'shadow:match:pending:' . $userId;
    }

    private function getPendingMatch(int $userId): ?array
    {
        $pending = Cache::get($this->pendingMatchKey($userId));

        if (!is_array($pending)) {
            return null;
        }

        $matchedAtRaw = $pending['matched_at'] ?? null;
        if ($matchedAtRaw) {
            try {
                $matchedAt = Carbon::parse($matchedAtRaw);
                if ($matchedAt->lt(now()->subSeconds(self::STALE_AFTER_SECONDS))) {
                    $this->forgetPendingMatchPair($userId);
                    return null;
                }
            } catch (\Throwable) {
                $this->forgetPendingMatchPair($userId);
                return null;
            }
        }

        $partnerId = (int) data_get($pending, 'partner.id', 0);
        $roomId = (string) ($pending['room_id'] ?? '');
        if ($partnerId > 0 && $roomId !== '') {
            $partnerPending = Cache::get($this->pendingMatchKey($partnerId));
            $partnerRoomId = (string) data_get($partnerPending, 'room_id', '');
            $partnerBackRef = (int) data_get($partnerPending, 'partner.id', 0);
            if (!is_array($partnerPending) || $partnerRoomId !== $roomId || $partnerBackRef !== $userId) {
                $this->forgetPendingMatchPair($userId);
                return null;
            }
        }

        return $pending;
    }

    private function putPendingMatch(int $userId, array $payload): void
    {
        Cache::put($this->pendingMatchKey($userId), $payload, self::PENDING_TTL_SECONDS);
    }

    private function forgetPendingMatch(int $userId): void
    {
        Cache::forget($this->pendingMatchKey($userId));
    }

    private function forgetPendingMatchPair(int $userId): void
    {
        $pending = Cache::get($this->pendingMatchKey($userId));
        Cache::forget($this->pendingMatchKey($userId));

        $partnerId = (int) data_get($pending, 'partner.id', 0);
        if ($partnerId > 0) {
            $partnerPending = Cache::get($this->pendingMatchKey($partnerId));
            $partnerRoomId = (string) data_get($partnerPending, 'room_id', '');
            $roomId = (string) data_get($pending, 'room_id', '');
            if ($partnerRoomId !== '' && $roomId !== '' && $partnerRoomId === $roomId) {
                Cache::forget($this->pendingMatchKey($partnerId));
            }
        }
    }

    private function sanitizeQueue(array $queue): array
    {
        $now = now()->getTimestamp();
        $unique = [];

        foreach ($queue as $entry) {
            if (!isset($entry['user_id'], $entry['created_at'])) {
                continue;
            }

            $entryUserId = (int) $entry['user_id'];
            $createdAt = (int) $entry['created_at'];

            if (($now - $createdAt) > self::STALE_AFTER_SECONDS) {
                continue;
            }

            $queuedUser = User::query()->find($entryUserId);
            if (!$queuedUser || !$this->hasRemainingMatchQuota($queuedUser) || $this->getPendingMatch($entryUserId)) {
                continue;
            }

            if (!isset($unique[$entryUserId]) || $createdAt < (int) $unique[$entryUserId]['created_at']) {
                $unique[$entryUserId] = [
                    'user_id' => $entryUserId,
                    'created_at' => $createdAt,
                ];
            }
        }

        return array_values($unique);
    }

    private function removeUserFromQueue(array $queue, int $userId): array
    {
        return array_values(array_filter($queue, fn ($entry) => (int) ($entry['user_id'] ?? 0) !== $userId));
    }

    private function queueContainsUser(array $queue, int $userId): bool
    {
        foreach ($queue as $entry) {
            if ((int) ($entry['user_id'] ?? 0) === $userId) {
                return true;
            }
        }

        return false;
    }

    private function enqueueUser(array $queue, int $userId): array
    {
        $queue = $this->removeUserFromQueue($queue, $userId);
        $queue[] = [
            'user_id' => $userId,
            'created_at' => now()->getTimestamp(),
        ];

        return $queue;
    }

    private function storeQueue(array $queue): void
    {
        Cache::put(self::QUEUE_KEY, array_values($queue), self::QUEUE_TTL_SECONDS);
    }

    private function attemptMatchFromQueue(User $user, array $queue): array
    {
        $queueWithoutUser = $this->removeUserFromQueue($queue, $user->id);

        while (count($queueWithoutUser) > 0) {
            usort($queueWithoutUser, fn ($a, $b) => ((int) ($a['created_at'] ?? 0)) <=> ((int) ($b['created_at'] ?? 0)));
            $matchedEntry = array_shift($queueWithoutUser);

            $otherUser = User::query()->find((int) ($matchedEntry['user_id'] ?? 0));
            if (!$otherUser || !$this->hasRemainingMatchQuota($otherUser) || $this->getPendingMatch($otherUser->id)) {
                continue;
            }

            if ($this->usersBlockedEachOther((int) $user->id, (int) $otherUser->id)) {
                continue;
            }

            return [
                'payload' => $this->createMatchPayload($user, $otherUser),
                'queue' => $queueWithoutUser,
            ];
        }

        return [
            'payload' => null,
            'queue' => $queue,
        ];
    }

    private function createMatchPayload(User $user, User $otherUser): array
    {
        $roomId = 'shadow-' . Str::uuid()->toString();
        $matchId = Str::uuid()->toString();
        $score = random_int(80, 99);
        $matchedAt = now();

        $this->recordUsage($user, $otherUser, $matchId, $roomId, $matchedAt);
        $this->recordUsage($otherUser, $user, $matchId, $roomId, $matchedAt);

        $userUsage = $this->usageSummary($user, $matchedAt);
        $otherUsage = $this->usageSummary($otherUser, $matchedAt);
        $matchedAtIso = $matchedAt->toISOString();

        $payloadForUser = $this->buildPayload($roomId, $matchId, $score, $matchedAtIso, $user, $otherUser, $userUsage);
        $payloadForOther = $this->buildPayload($roomId, $matchId, $score, $matchedAtIso, $otherUser, $user, $otherUsage);

        $this->putPendingMatch($user->id, $payloadForUser);
        $this->putPendingMatch($otherUser->id, $payloadForOther);

        $this->publishMatchFound($user->id, $payloadForUser);
        $this->publishMatchFound($otherUser->id, $payloadForOther);

        return [
            'room_id' => $roomId,
            'match_id' => $matchId,
            'partner' => $payloadForUser['partner'],
            'score' => $score,
            ...$userUsage,
        ];
    }

    private function buildPayload(string $roomId, string $matchId, int $score, string $matchedAt, User $me, User $partner, array $usage): array
    {
        return [
            'room_id' => $roomId,
            'match_id' => $matchId,
            'score' => $score,
            'matched_at' => $matchedAt,
            'partner' => [
                'id' => $partner->id,
                'name' => $partner->name,
                'profile_image' => $partner->profile_image ?? null,
                'avatar_url' => $partner->avatar_url,
                'role' => $partner->role,
            ],
            'me' => [
                'id' => $me->id,
                'name' => $me->name,
                'profile_image' => $me->profile_image ?? null,
                'avatar_url' => $me->avatar_url,
                'role' => $me->role,
            ],
            ...$usage,
        ];
    }

    private function publishMatchFound(int $userId, array $payload): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) {
            return;
        }

        $parts = explode(':', trim($key), 2);
        if (count($parts) !== 2) {
            return;
        }

        [$keyName, $keySecret] = $parts;
        $channel = 'shadow:match:' . $userId;

        try {
            Http::asJson()
                ->withBasicAuth($keyName, $keySecret)
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => 'match:found',
                    'data' => $payload,
                ]);
        } catch (\Throwable $exception) {
            Log::warning('Shadow match publish failed', [
                'user_id' => $userId,
                'channel' => $channel,
                'message' => $exception->getMessage(),
            ]);
        }
    }

    private function recordUsage(User $user, User $matchedUser, string $matchId, string $roomId, $matchedAt): void
    {
        ShadowMatchUsage::query()->firstOrCreate(
            [
                'user_id' => $user->id,
                'match_id' => $matchId,
            ],
            [
                'matched_user_id' => $matchedUser->id,
                'room_id' => $roomId,
                'matched_at' => $matchedAt,
            ]
        );
    }

    private function hasRemainingMatchQuota(User $user): bool
    {
        $usage = $this->usageSummary($user);
        return $usage['is_unlimited'] || $usage['remaining_count'] > 0;
    }

    private function buildUsagePayload(User $user): array
    {
        return $this->usageSummary($user);
    }

    private function usageSummary(User $user, $referenceTime = null): array
    {
        $moment = $referenceTime ? Carbon::parse($referenceTime) : now();
        $start = $moment->copy()->startOfDay();
        $end = $moment->copy()->endOfDay();

        $usedCount = ShadowMatchUsage::query()
            ->where('user_id', $user->id)
            ->whereBetween('matched_at', [$start, $end])
            ->count();

        if ($this->hasUnlimitedShadowAccess($user, $moment)) {
            return [
                'daily_limit' => null,
                'used_count' => $usedCount,
                'remaining_count' => null,
                'is_unlimited' => true,
            ];
        }

        return [
            'daily_limit' => self::DAILY_MATCH_LIMIT,
            'used_count' => $usedCount,
            'remaining_count' => max(self::DAILY_MATCH_LIMIT - $usedCount, 0),
            'is_unlimited' => false,
        ];
    }

    private function hasUnlimitedShadowAccess(User $user, Carbon $moment): bool
    {
        if (!$user->is_premium) {
            return false;
        }

        if (!$user->premium_until) {
            return true;
        }

        return $user->premium_until->greaterThan($moment);
    }
}
