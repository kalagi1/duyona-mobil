<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\DirectConversation;
use App\Models\DirectConversationParticipant;
use App\Models\DirectMessage;
use App\Models\UserBlock;
use App\Models\UserDeviceToken;
use App\Models\UserFollow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Carbon;

class DirectMessageController extends Controller
{
    public function conversations(Request $request)
    {
        $userId = (int) $request->user()->id;
        return response()->json($this->buildConversationList($userId, false));
    }

    public function requests(Request $request)
    {
        $userId = (int) $request->user()->id;
        return response()->json($this->buildConversationList($userId, true));
    }

    /**
     * Bir kullanicinin anlik cevrimici durumu + son gorulme zamani.
     * Mesaj ekraninin ust basliginda "Cevrimici / X dk once goruldu" icin.
     */
    public function presence(Request $request, $user)
    {
        $targetId = (int) $user;

        $lastActiveAt = UserDeviceToken::query()
            ->where('user_id', $targetId)
            ->max('last_active_at');

        return response()->json([
            'user_id' => $targetId,
            'is_online' => $this->isUserOnline($targetId),
            'last_seen_at' => $lastActiveAt ? Carbon::parse($lastActiveAt)->toIso8601String() : null,
        ]);
    }

    /**
     * Istemci mesaj ekranindayken kendi presence'ini gunceller.
     * (Global /devices/presence zaten var; bu sadece uyumluluk icin.)
     */
    public function updatePresence(Request $request)
    {
        $userId = (int) $request->user()->id;
        $isActive = (bool) $request->boolean('is_online', true);

        UserDeviceToken::query()
            ->where('user_id', $userId)
            ->update([
                'app_state' => $isActive ? 'active' : 'background',
                'last_active_at' => Carbon::now(),
            ]);

        return response()->json([
            'user_id' => $userId,
            'is_online' => $isActive,
            'last_seen_at' => Carbon::now()->toIso8601String(),
        ]);
    }

    public function createConversation(Request $request)
    {
        $userId = (int) $request->user()->id;
        $data = $request->validate([
            'target_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'participant_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $targetUserId = (int) ($data['target_user_id'] ?? $data['user_id'] ?? $data['participant_id'] ?? 0);
        if ($targetUserId <= 0 || $targetUserId === $userId) {
            return response()->json(['message' => 'Geçerli bir kullanıcı seçin.'], 422);
        }

        if ($this->hasBlockingRelation($userId, $targetUserId)) {
            return response()->json(['message' => 'Bu kullanıcıyla mesajlaşamazsınız.'], 422);
        }

        $existingConversationId = DirectConversationParticipant::query()
            ->from('direct_conversation_participants as p1')
            ->join('direct_conversation_participants as p2', 'p1.conversation_id', '=', 'p2.conversation_id')
            ->where('p1.user_id', $userId)
            ->where('p2.user_id', $targetUserId)
            ->value('p1.conversation_id');

        if ($existingConversationId) {
            $conversation = DirectConversation::query()->find($existingConversationId);
            if ($conversation) {
                $otherUserId = $this->getOtherParticipantId($conversation->id, $userId);
                if ($otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
                    return response()->json(['message' => 'Bu kullanıcıyla mesajlaşamazsınız.'], 422);
                }

                if ($this->hasAppointmentMessagingAccess($userId, $targetUserId) && $conversation->is_request) {
                    $conversation->is_request = false;
                    $conversation->save();
                }

                DirectConversationParticipant::query()
                    ->where('conversation_id', $conversation->id)
                    ->where('user_id', $userId)
                    ->update(['hidden_at' => null]);

                return response()->json($this->serializeConversation($conversation, $userId));
            }
        }

        $isMutualFollow = UserFollow::query()
            ->where('follower_id', $userId)
            ->where('followed_id', $targetUserId)
            ->where('status', 'accepted')
            ->exists() && UserFollow::query()
            ->where('follower_id', $targetUserId)
            ->where('followed_id', $userId)
            ->where('status', 'accepted')
            ->exists();

        $hasAppointmentAccess = $this->hasAppointmentMessagingAccess($userId, $targetUserId);

        $conversation = DB::transaction(function () use ($userId, $targetUserId, $isMutualFollow, $hasAppointmentAccess) {
            $conv = DirectConversation::query()->create([
                'created_by_user_id' => $userId,
                'is_request' => !($isMutualFollow || $hasAppointmentAccess),
            ]);

            DirectConversationParticipant::query()->create([
                'conversation_id' => $conv->id,
                'user_id' => $userId,
                'last_read_at' => now(),
            ]);

            DirectConversationParticipant::query()->create([
                'conversation_id' => $conv->id,
                'user_id' => $targetUserId,
                'last_read_at' => null,
            ]);

            return $conv;
        });

        $this->publishConversationUpdatedForParticipants($conversation->id);

        return response()->json($this->serializeConversation($conversation, $userId), 201);
    }

    public function messages(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        $otherUserId = $this->getOtherParticipantId($conversation->id, $userId);
        if ($otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        $data = $request->validate([
            'before_id' => ['nullable', 'integer', 'exists:direct_messages,id'],
        ]);

        $participants = DirectConversationParticipant::where('conversation_id', $conversation->id)->get();
        $mine = $participants->firstWhere('user_id', $userId);
        $peer = $participants->first(fn ($p) => (int) $p->user_id !== $userId);
        $cutoff = (int) ($mine?->cleared_before_message_id ?? 0);
        $previousReadAt = $mine?->last_read_at;
        $query = DirectMessage::query()
            ->with(['user:id,name,username,avatar_url,profile_image,role'])
            ->where('conversation_id', $conversation->id)->where('id', '>', $cutoff);

        if (!empty($data['before_id'])) {
            $query->where('id', '<', (int) $data['before_id']);
        }

        $chunk = $query
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $messages = $chunk->sortBy('id')->values();
        $oldestId = $chunk->min('id');
        $hasMore = false;

        if ($oldestId) {
            $hasMore = DirectMessage::query()
                ->where('conversation_id', $conversation->id)
                ->where('id', '>', $cutoff)->where('id', '<', $oldestId)
                ->exists();
        }

        $messages = DirectMessage::query()
            ->whereIn('id', $messages->pluck('id'))
            ->with(['user:id,name,username,avatar_url,profile_image,role'])
            ->orderBy('id', 'asc')
            ->get();

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->update(['last_read_at' => now()]);

        return response()->json([
            'items' => $messages,
            'has_more' => $hasMore,
            'next_before_id' => $oldestId,
            'peer_last_read_at' => $peer?->last_read_at,
            'my_last_read_at' => $previousReadAt,
            'cleared_before_message_id' => $cutoff,
        ]);
    }

    public function send(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        $otherUserId = $this->getOtherParticipantId($conversation->id, $userId);
        if ($otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
            return response()->json(['message' => 'Bu kullanıcıya mesaj gönderemezsiniz.'], 403);
        }

        // Multipart calismayan sunucularda istemci "attachment_base64" gonderir.
        if (!$request->hasFile('attachment')) {
            $b64 = \App\Support\Base64Media::toUploadedFile(
                $request->input('attachment_base64'),
                'dm-attachment'
            );
            if ($b64) {
                $request->files->set('attachment', $b64);
                $request = Request::createFrom($request);
            }
        }

        $data = $request->validate([
            'message' => ['nullable', 'string', 'max:2000', 'required_without:attachment'],
            'attachment' => ['nullable', 'file', 'max:10240', 'required_without:message'],
        ]);

        if ($conversation->is_request) {
            $conversation->is_request = false;
            $conversation->save();
        }

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->update(['hidden_at' => null]);

        $attachmentPath = null;
        $attachmentType = null;
        $attachmentName = null;
        $attachmentSize = null;

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentPath = $file->store('direct-messages', 'public');
            $attachmentName = $file->getClientOriginalName();
            $attachmentSize = $file->getSize();
            $mime = (string) ($file->getMimeType() ?: $file->getClientMimeType());
            $clientMime = (string) $file->getClientMimeType();
            $isAudio = str_starts_with($mime, 'audio/')
                || str_starts_with($clientMime, 'audio/')
                || (bool) preg_match('/\.(m4a|aac|mp3|wav|webm)$/i', (string) $attachmentName);
            $attachmentType = str_starts_with($mime, 'image/') ? 'image' : ($isAudio ? 'audio' : 'file');
        }

        $message = DirectMessage::query()->create([
            'conversation_id' => $conversation->id,
            'user_id' => $userId,
            'message' => trim((string) ($data['message'] ?? '')),
            'attachment_path' => $attachmentPath,
            'attachment_type' => $attachmentType,
            'attachment_name' => $attachmentName,
            'attachment_size' => $attachmentSize,
        ]);

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->update(['last_read_at' => now()]);

        $message->load(['user:id,name,username,avatar_url,profile_image,role']);
        $this->publishMessageEvent($conversation->id, $message);
        $this->publishConversationUpdatedForParticipants($conversation->id);
        $this->notifyConversationParticipants($conversation->id, $message, $userId);

        return response()->json($message, 201);
    }

    public function destroy(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->update(['hidden_at' => now(), 'cleared_before_message_id' => (int) DirectMessage::where('conversation_id', $conversation->id)->max('id')]);

        $visibleParticipantCount = DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->whereNull('hidden_at')
            ->count();

        if ($visibleParticipantCount === 0) {
            $attachments = DirectMessage::query()
                ->where('conversation_id', $conversation->id)
                ->whereNotNull('attachment_path')
                ->pluck('attachment_path')
                ->filter()
                ->all();

            if (!empty($attachments)) {
                Storage::disk('public')->delete($attachments);
            }

            $conversation->delete();
        }

        return response()->json(['status' => 'deleted']);
    }

    public function markRead(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->update(['last_read_at' => now()]);

        $this->publishAbly("dm:conversation:{$conversation->id}", 'read', ['user_id'=>$userId, 'read_at'=>now()->toISOString()]);
        $this->publishConversationUpdatedForParticipants($conversation->id);

        return response()->json(['ok' => true]);
    }

    public function markAllRead(Request $request)
    {
        $userId = (int) $request->user()->id;
        DirectConversationParticipant::query()
            ->where('user_id', $userId)
            ->update(['last_read_at' => now()]);

        $conversationIds = DirectConversationParticipant::query()
            ->where('user_id', $userId)
            ->pluck('conversation_id')
            ->all();

        foreach ($conversationIds as $conversationId) {
            $this->publishConversationUpdatedForParticipants((int) $conversationId);
        }

        return response()->json(['ok' => true]);
    }

    private function buildConversationList(int $userId, bool $requests): array
    {
        $conversationIds = DirectConversationParticipant::query()
            ->where('user_id', $userId)
            ->whereNull('hidden_at')
            ->pluck('conversation_id');

        if ($conversationIds->isEmpty()) {
            return [];
        }

        $conversations = DirectConversation::query()
            ->whereIn('id', $conversationIds)
            ->orderByDesc('updated_at')
            ->get();

        $rows = $conversations
            ->map(fn (DirectConversation $conversation) => $this->serializeConversation($conversation, $userId))
            ->filter(fn ($row) => !empty($row['id']) && !empty($row['participant']))
            ->values();

        // Aynı kişiyle mesajlı başka bir konuşma varsa, mesajı olmayan boş konuşma/istek satırı gizlenir
        // (aynı kişi listede iki kez görünmesin; boş satırda kaybolan mesaj yoktur).
        $withMessages = $rows
            ->filter(fn ($row) => !empty($row['last_message']))
            ->map(fn ($row) => (int) $row['participant']['id'])
            ->flip();
        $rows = $rows->filter(fn ($row) => !empty($row['last_message']) || !$withMessages->has((int) $row['participant']['id']));

        // Hiç mesajı olmayan "istek" kabul edilecek bir şey içermez → gösterme
        $rows = $rows->filter(fn ($row) => !($row['is_request'] && empty($row['last_message'])));

        return $rows
            ->filter(fn ($row) => (bool) $row['is_request'] === $requests)
            ->values()
            ->all();
    }

    private function serializeConversation(DirectConversation $conversation, int $myUserId): array
    {
        $participantRows = DirectConversationParticipant::query()
            ->with(['user:id,name,username,avatar_url,profile_image,role'])
            ->where('conversation_id', $conversation->id)
            ->get();

        $myParticipant = $participantRows->firstWhere('user_id', $myUserId);
        $otherParticipant = $participantRows->first(fn ($p) => (int) $p->user_id !== $myUserId);
        if (!$otherParticipant || !$otherParticipant->user) {
            return [];
        }

        if ($this->hasBlockingRelation($myUserId, (int) $otherParticipant->user->id)) {
            return [];
        }

        $lastMessage = DirectMessage::query()
            ->where('id', '>', (int) ($myParticipant?->cleared_before_message_id ?? 0))
            ->where('conversation_id', $conversation->id)
            ->latest('id')
            ->first();

        $unreadCountQuery = DirectMessage::query()
            ->where('id', '>', (int) ($myParticipant?->cleared_before_message_id ?? 0))
            ->where('conversation_id', $conversation->id)
            ->where('user_id', '!=', $myUserId);

        if ($myParticipant?->last_read_at) {
            $unreadCountQuery->where('created_at', '>', $myParticipant->last_read_at);
        }

        $unreadCount = $unreadCountQuery->count();

        return [
            'id' => $conversation->id,
            'is_request' => (bool) $conversation->is_request,
            'participant' => [
                'id' => $otherParticipant->user->id,
                'name' => $otherParticipant->user->name,
                'username' => $otherParticipant->user->username,
                'role' => $otherParticipant->user->role,
                'avatar_url' => $otherParticipant->user->avatar_url,
                'profile_image' => $otherParticipant->user->profile_image,
                'is_online' => $this->isUserOnline((int) $otherParticipant->user->id),
            ],
            'last_message' => $lastMessage ? [
                'id' => $lastMessage->id,
                'message' => $lastMessage->message,
                'user_id' => $lastMessage->user_id,
                'created_at' => $lastMessage->created_at?->toISOString(),
            ] : null,
            'last_message_text' => $this->messagePreview($lastMessage),
            'last_message_at' => $lastMessage?->created_at?->toISOString() ?: $conversation->updated_at?->toISOString(),
            'unread_count' => $unreadCount,
            'updated_at' => $conversation->updated_at?->toISOString(),
        ];
    }

    private function isParticipant(int $conversationId, int $userId): bool
    {
        return DirectConversationParticipant::query()
            ->where('conversation_id', $conversationId)
            ->where('user_id', $userId)
            ->exists();
    }

    private function getOtherParticipantId(int $conversationId, int $userId): int
    {
        return (int) DirectConversationParticipant::query()
            ->where('conversation_id', $conversationId)
            ->where('user_id', '!=', $userId)
            ->value('user_id');
    }

    private function hasBlockingRelation(int $userId, int $otherUserId): bool
    {
        return UserBlock::query()
            ->where(function ($query) use ($userId, $otherUserId) {
                $query
                    ->where('blocker_id', $userId)
                    ->where('blocked_user_id', $otherUserId);
            })
            ->orWhere(function ($query) use ($userId, $otherUserId) {
                $query
                    ->where('blocker_id', $otherUserId)
                    ->where('blocked_user_id', $userId);
            })
            ->exists();
    }

    private function hasAppointmentMessagingAccess(int $userId, int $otherUserId): bool
    {
        return Appointment::query()
            ->where('status', '!=', 'cancelled')
            ->where(function ($query) use ($userId, $otherUserId) {
                $query
                    ->where(function ($subQuery) use ($userId, $otherUserId) {
                        $subQuery
                            ->where('user_id', $otherUserId)
                            ->where('client_user_id', $userId);
                    })
                    ->orWhere(function ($subQuery) use ($userId, $otherUserId) {
                        $subQuery
                            ->where('user_id', $userId)
                            ->where('client_user_id', $otherUserId);
                    });
            })
            ->exists();
    }

    private function publishMessageEvent(int $conversationId, DirectMessage $message): void
    {
        $this->publishAbly("dm:conversation:{$conversationId}", 'message', [
            'id' => (int) $message->id,
            'conversation_id' => $conversationId,
            'user_id' => (int) $message->user_id,
            'message' => (string) $message->message,
            'created_at' => $message->created_at?->toISOString(),
            'attachment_type' => $message->attachment_type,
            'attachment_name' => $message->attachment_name,
            'attachment_size' => $message->attachment_size,
            'attachment_url' => $message->attachment_url,
            'user' => [
                'id' => (int) ($message->user?->id ?? 0),
                'name' => $message->user?->name,
                'username' => $message->user?->username,
                'avatar_url' => $message->user?->avatar_url,
                'profile_image' => $message->user?->profile_image,
                'role' => $message->user?->role,
            ],
        ]);
    }

    private function publishConversationUpdatedForParticipants(int $conversationId): void
    {
        $participants = DirectConversationParticipant::query()
            ->where('conversation_id', $conversationId)
            ->pluck('user_id');

        foreach ($participants as $participantUserId) {
            $payload = $this->serializeConversation(
                DirectConversation::query()->find($conversationId),
                (int) $participantUserId
            );
            if (empty($payload)) continue;
            $this->publishAbly("dm:user:{$participantUserId}", 'conversation.updated', $payload);
        }
    }

    private function notifyConversationParticipants(int $conversationId, DirectMessage $message, int $senderUserId): void
    {
        $participantIds = DirectConversationParticipant::query()
            ->where('conversation_id', $conversationId)
            ->where('user_id', '!=', $senderUserId)
            ->pluck('user_id');

        if ($participantIds->isEmpty()) {
            return;
        }

        $senderName = (string) ($message->user?->name ?: 'Bir kullanıcı');
        $senderAvatar = $message->user?->avatar_url ?: $message->user?->profile_image;
        $title = $senderName . ' sana mesaj gönderdi';
        $body = $this->messagePreview($message);
        $data = [
            'type' => 'direct_message',
            'notification_type' => 'direct_message',
            'conversation_id' => $conversationId,
            'message_id' => (int) $message->id,
            'sender_id' => (int) $message->user_id,
            'sender_name' => $senderName,
            'sender_avatar_url' => $senderAvatar,
            'target_user_id' => (int) $message->user_id,
        ];

        foreach ($participantIds as $participantId) {
            $this->sendPushToUser((int) $participantId, $title, $body, $data);
        }
    }

    private function messagePreview(?DirectMessage $message): ?string
    {
        if (!$message) {
            return null;
        }

        if ($message->attachment_type === 'image') {
            return $message->message
                ? 'Fotoğraf: ' . mb_strimwidth((string) $message->message, 0, 70, '...')
                : 'Fotoğraf gönderildi';
        }

        if ($message->attachment_type === 'audio') return 'Sesli mesaj';

        if ($message->attachment_type === 'file') {
            return $message->attachment_name
                ? 'Dosya: ' . $message->attachment_name
                : 'Dosya gönderildi';
        }

        return mb_strimwidth((string) $message->message, 0, 120, '...');
    }

    private function isUserOnline(int $userId): bool
    {
        return UserDeviceToken::query()
            ->where('user_id', $userId)
            ->where('app_state', 'active')
            ->where('last_active_at', '>=', Carbon::now()->subMinutes(5))
            ->exists();
    }

    private function sendPushToUser(int $userId, string $title, string $body, array $data = []): void
    {
        if (!app(\App\Services\NotificationPolicyService::class)->allows($userId, 'message', null, true)) return;
        // The installed app reports foreground/background via /devices/presence.
        // Do not expire an active state: it does not send periodic heartbeats.
        // Filtering each device also preserves push on the user's other background devices.
        $tokens = UserDeviceToken::where('user_id', $userId)
            ->where(function ($query) {
                $query->whereNull('app_state')->orWhere('app_state', '!=', 'active');
            })
            ->pluck('expo_push_token')
            ->filter()
            ->unique()
            ->values()
            ->all();

        if (count($tokens) === 0) {
            return;
        }

        $messages = array_map(fn ($token) => [
            'to' => $token,
            'title' => $title,
            'body' => $body,
            'data' => $data,
            'sound' => 'default',
            'priority' => 'high',
        ], $tokens);

        try {
            $response = Http::withHeaders([
                'Content-Type' => 'application/json',
            ])->post('https://exp.host/--/api/v2/push/send', $messages);

            Log::info('Direct message Expo push response', [
                'user_id' => $userId,
                'token_count' => count($tokens),
                'tokens' => $tokens,
                'status' => $response->status(),
                'response' => $response->json() ?: $response->body(),
            ]);
        } catch (\Throwable $e) {
            Log::error('Direct message Expo push failed', [
                'user_id' => $userId,
                'token_count' => count($tokens),
                'tokens' => $tokens,
                'error' => $e->getMessage(),
            ]);
        }
    }

    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) return;

        $parts = explode(':', $key, 2);
        if (count($parts) !== 2) return;
        [$keyName, $keySecret] = $parts;

        Http::asJson()
            ->withBasicAuth($keyName, $keySecret)
            ->post("https://rest.ably.io/channels/{$channel}/messages", [
                'name' => $name,
                'data' => $data,
            ])
            ->throwIfServerError();
    }
}
