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

    public function updateNotificationPreference(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        abort_unless($this->isParticipant($conversation->id, $userId), 403, 'Bu sohbete erişim yok.');
        $data = $request->validate(['is_muted' => 'required|boolean']);
        DirectConversationParticipant::where('conversation_id', $conversation->id)->where('user_id', $userId)
            ->update(['is_muted' => (bool) $data['is_muted']]);
        return response()->json(['conversation_id' => $conversation->id, 'is_muted' => (bool) $data['is_muted']]);
    }

    public function updateGroupPhoto(Request $request, DirectConversation $conversation)
    {
        abort_unless($conversation->is_group && $this->isParticipant($conversation->id, (int) $request->user()->id), 403, 'Bu gruba erişim yok.');
        $file = $request->file('image') ?: \App\Support\Base64Media::toUploadedFile($request->input('image_base64'), 'group');
        \Illuminate\Support\Facades\Validator::make(['image'=>$file], [
            'image'=>['required','image','mimes:jpg,jpeg,png,webp','max:5120']
        ])->validate();
        $path = $file->store('group-avatars','public');
        $oldPath = $conversation->avatar_path;
        try {
            $conversation->update(['avatar_path'=>$path]);
        } catch (\Throwable $e) {
            Storage::disk('public')->delete($path);
            throw $e;
        }
        if ($oldPath && str_starts_with($oldPath,'group-avatars/')) Storage::disk('public')->delete($oldPath);
        $this->publishConversationUpdatedForParticipants($conversation->id);
        return response()->json($this->serializeConversation($conversation,(int) $request->user()->id));
    }

    private function authorizeGroup(Request $request, DirectConversation $conversation, bool $manager = false): void
    {
        abort_unless($conversation->is_group && $this->isParticipant($conversation->id, (int) $request->user()->id), 403, 'Bu gruba erişim yok.');
        abort_if($manager && (int) $conversation->created_by_user_id !== (int) $request->user()->id, 403, 'Kişileri yalnızca grup yöneticisi değiştirebilir.');
    }

    public function groupDetails(Request $request, DirectConversation $conversation)
    {
        $this->authorizeGroup($request, $conversation);
        $members = $conversation->participants()->with('user:id,name,username,avatar_url,profile_image,role')->get();
        return response()->json([
            'id' => $conversation->id, 'name' => $conversation->name,
            'description' => $conversation->description ?? '',
            'avatar_url' => $conversation->avatar_path ? Storage::disk('public')->url($conversation->avatar_path) : null,
            'can_manage_members' => (int) $conversation->created_by_user_id === (int) $request->user()->id,
            'members' => $members->filter(fn ($row) => $row->user)->map(fn ($row) => [
                'id' => $row->user_id, 'name' => $row->user->name,
                'username' => $row->user->username, 'role' => $row->user->role,
                'avatar_url' => $row->user->avatar_url, 'profile_image' => $row->user->profile_image,
                'is_admin' => (int) $row->user_id === (int) $conversation->created_by_user_id,
            ])->values(),
        ]);
    }

    public function updateGroup(Request $request, DirectConversation $conversation)
    {
        $this->authorizeGroup($request, $conversation);
        $request->merge(['name' => trim((string) $request->input('name'))]);
        $data = $request->validate(['name' => 'required|string|max:80', 'description' => 'nullable|string|max:1000']);
        $conversation->update(['name' => $data['name'], 'description' => trim((string) ($data['description'] ?? ''))]);
        $this->publishConversationUpdatedForParticipants($conversation->id);
        return $this->groupDetails($request, $conversation);
    }

    public function addGroupMembers(Request $request, DirectConversation $conversation)
    {
        $this->authorizeGroup($request, $conversation, true);
        $data = $request->validate(['user_ids' => 'required|array|min:1|max:49', 'user_ids.*' => 'required|integer|distinct|exists:users,id']);
        DB::transaction(function () use ($request, $conversation, $data) {
            DirectConversation::whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            $existing = $conversation->participants()->pluck('user_id')->map(fn ($id) => (int) $id);
            $ids = collect($data['user_ids'])->map(fn ($id) => (int) $id)->diff($existing);
            abort_if($existing->count() + $ids->count() > 50, 422, 'Grupta en fazla 50 kişi olabilir.');
            foreach ($ids as $id) {
                abort_unless(\App\Models\User::whereKey($id)->exists(), 422, 'Kullanıcı bulunamadı.');
                abort_unless(UserFollow::where('follower_id', $request->user()->id)->where('followed_id', $id)->where('status', 'accepted')->exists(), 422, 'Yalnızca takip ettiğiniz kişileri ekleyebilirsiniz.');
                foreach ($existing as $memberId) {
                    abort_if($this->hasBlockingRelation($memberId, $id), 422, 'Engelleme ilişkisi olan kişi bu gruba eklenemez.');
                }
            }
            foreach ($ids as $id) DirectConversationParticipant::create(['conversation_id' => $conversation->id, 'user_id' => $id, 'last_read_at' => now()]);
        });
        $this->publishConversationUpdatedForParticipants($conversation->id);
        return $this->groupDetails($request, $conversation);
    }

    public function removeGroupMember(Request $request, DirectConversation $conversation, int $userId)
    {
        $this->authorizeGroup($request, $conversation, true);
        abort_if($userId === (int) $conversation->created_by_user_id, 422, 'Grup yöneticisi çıkarılamaz.');
        DB::transaction(function () use ($conversation, $userId) {
            DirectConversation::whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            $removed = $conversation->participants()->where('user_id', $userId)->delete();
            abort_unless($removed, 404, 'Kişi grupta değil.');
        });
        $this->publishAbly("dm:user:{$userId}", 'conversation.removed', ['id' => $conversation->id]);
        $this->publishConversationUpdatedForParticipants($conversation->id);
        return $this->groupDetails($request, $conversation);
    }

    public function createGroup(Request $request)
    {
        $request->merge(['name' => trim((string) $request->input('name'))]);
        $data = $request->validate([
            'name' => ['required','string','max:80'],
            'user_ids' => ['required','array','min:2','max:49'],
            'user_ids.*' => ['required','integer','distinct','exists:users,id'],
        ]);
        $userId = (int) $request->user()->id;
        $ids = collect($data['user_ids'])->map(fn($id) => (int) $id)->unique()->reject(fn($id) => $id === $userId)->values();
        abort_if($ids->count() < 2, 422, 'En az iki kişi seçin.');
        foreach ($ids as $id) {
            abort_if($this->hasBlockingRelation($userId, $id), 422, 'Engellenmiş bir kullanıcı gruba eklenemez.');
            abort_unless(\App\Models\User::whereKey($id)->exists(), 422, 'Kullanıcı bulunamadı.');
            abort_unless(UserFollow::where('follower_id',$userId)->where('followed_id',$id)->where('status','accepted')->exists(), 422, 'Yalnızca takip ettiğiniz kişileri seçebilirsiniz.');
        }
        $conversation = DB::transaction(function () use ($data,$userId,$ids) {
            $conversation = DirectConversation::create(['created_by_user_id'=>$userId,'is_request'=>false,'is_group'=>true,'name'=>$data['name']]);
            foreach ($ids->prepend($userId) as $id) {
                DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$id,'last_read_at'=>$id === $userId ? now() : null]);
            }
            return $conversation;
        });
        $this->publishConversationUpdatedForParticipants($conversation->id);
        return response()->json($this->serializeConversation($conversation,$userId),201);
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
            ->join('direct_conversations as c', 'c.id', '=', 'p1.conversation_id')
            ->where('c.is_group', false)
            ->where('p1.user_id', $userId)
            ->where('p2.user_id', $targetUserId)
            ->value('p1.conversation_id');

        if ($existingConversationId) {
            $conversation = DirectConversation::query()->find($existingConversationId);
            if ($conversation) {
                $otherUserId = $this->getOtherParticipantId($conversation->id, $userId);
                if (!$conversation->is_group && $otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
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
        if (!$conversation->is_group && $otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        $data = $request->validate([
            'before_id' => ['nullable', 'integer', 'exists:direct_messages,id'],
        ]);

        $cutoff = (int) (DirectConversationParticipant::where('conversation_id', $conversation->id)
            ->where('user_id', $userId)->value('cleared_before_message_id') ?? 0);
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
                ->where('id', '<', $oldestId)
                ->exists();
        }

        $messages = DirectMessage::query()
            ->whereIn('id', $messages->pluck('id'))
            ->with(['user:id,name,username,avatar_url,profile_image,role', 'replyTo.user:id,name'])
            ->orderBy('id', 'asc')
            ->get();

        $myParticipant = DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->first();
        $previousLastReadAt = $myParticipant?->last_read_at;

        $peerParticipant = DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', '!=', $userId)
            ->first();

        return response()->json([
            'items' => $messages->map(fn (DirectMessage $m) => $this->formatMessage($m))->values(),
            'has_more' => $hasMore,
            'next_before_id' => $oldestId,
            'cleared_before_message_id' => $cutoff,
            'my_last_read_at' => $previousLastReadAt?->toISOString(),
            'is_muted' => (bool) DirectConversationParticipant::where('conversation_id', $conversation->id)->where('user_id', $userId)->value('is_muted'),
            'peer_last_read_at' => $conversation->is_group ? null : $peerParticipant?->last_read_at?->toISOString(),
            'is_group' => (bool) $conversation->is_group,
            'name' => $conversation->name,
            'avatar_url' => $conversation->avatar_path ? Storage::disk('public')->url($conversation->avatar_path) : null,
        ]);
    }

    public function send(Request $request, DirectConversation $conversation)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        $otherUserId = $this->getOtherParticipantId($conversation->id, $userId);
        if (!$conversation->is_group && $otherUserId > 0 && $this->hasBlockingRelation($userId, $otherUserId)) {
            return response()->json(['message' => 'Bu kullanıcıya mesaj gönderemezsiniz.'], 403);
        }

        if ($request->filled('story_id')) return $this->sendStoryReply($request, $conversation, $userId);

        // Keep the converted upload explicit: hasFile()/allFiles() caches the
        // initial file bag, so mutating $request->files later hides JSON uploads.
        $file = $request->file('attachment');
        if (!$file) {
            $file = \App\Support\Base64Media::toUploadedFile(
                $request->input('attachment_base64'),
                'dm-attachment'
            );
        }

        $data = \Illuminate\Support\Facades\Validator::make(
            array_replace($request->all(), ['attachment' => $file]),
            [
                'message' => ['nullable', 'string', 'max:2000', 'required_without:attachment'],
                'attachment' => ['nullable', 'file', 'max:10240', 'required_without:message'],
                'reply_to_id' => ['nullable', 'integer'],
            ]
        )->validate();

        $replyToId = null;
        if (!empty($data['reply_to_id'])) {
            $replyExists = DirectMessage::query()
                ->where('id', (int) $data['reply_to_id'])
                ->where('conversation_id', $conversation->id)
                ->exists();
            $replyToId = $replyExists ? (int) $data['reply_to_id'] : null;
        }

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

        if ($file) {
            $attachmentPath = $file->store('direct-messages', 'public');
            $attachmentName = $file->getClientOriginalName();
            $attachmentSize = $file->getSize();
            $mime = (string) $file->getMimeType();
            $attachmentType = str_starts_with($mime, 'image/') ? 'image'
                : ((str_starts_with($mime, 'audio/') || ($mime === 'video/mp4' && strtolower($file->getClientOriginalExtension()) === 'm4a')) ? 'audio' : 'file');
        }

        $message = DirectMessage::query()->create([
            'conversation_id' => $conversation->id,
            'user_id' => $userId,
            'message' => trim((string) ($data['message'] ?? '')),
            'reply_to_id' => $replyToId,
            'attachment_path' => $attachmentPath,
            'attachment_type' => $attachmentType,
            'attachment_name' => $attachmentName,
            'attachment_size' => $attachmentSize,
        ]);

        DirectConversationParticipant::query()
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $userId)
            ->update(['last_read_at' => now()]);

        $message->load(['user:id,name,username,avatar_url,profile_image,role', 'replyTo.user:id,name']);
        $this->publishMessageEvent($conversation->id, $message);
        $this->publishConversationUpdatedForParticipants($conversation->id);
        $this->notifyConversationParticipants($conversation->id, $message, $userId);

        return response()->json($this->formatMessage($message), 201);
    }

    private function sendStoryReply(Request $request, DirectConversation $conversation, int $userId)
    {
        abort_unless(app(\App\Services\StoryNotifications::class)->available(), 426, 'Story yanıtı için sunucuyu güncelle.');
        $data=$request->validate(['story_id'=>'required|integer|min:1','client_message_id'=>['required','string','max:100','regex:/^[a-zA-Z0-9_-]+$/'],'message'=>'required|string|max:2000']);
        abort_if($conversation->is_group || $request->hasFile('attachment') || $request->filled('attachment_base64'),422);
        $hash=hash('sha256',json_encode([(int)$data['story_id'],trim($data['message'])],JSON_THROW_ON_ERROR));
        $created=false;
        $message=DB::transaction(function()use($conversation,$userId,$data,$hash,&$created){
            $locked=DirectConversation::whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            $participants=DirectConversationParticipant::where('conversation_id',$locked->id)->get();
            abort_unless($participants->count()===2 && $participants->contains('user_id',$userId),403);
            $other=$participants->first(fn($p)=>(int)$p->user_id!==$userId);
            abort_unless($other && !$this->hasBlockingRelation($userId,(int)$other->user_id),403);
            $existing=DirectMessage::where('conversation_id',$locked->id)->where('user_id',$userId)->where('client_message_id',$data['client_message_id'])->first();
            if($existing){abort_unless(hash_equals((string)$existing->request_hash,$hash),409);return $existing;}
            $story=\App\Models\Story::findOrFail($data['story_id']);
            abort_unless((int)$story->user_id===(int)$other->user_id && app(\App\Services\StoryAccess::class)->canReply($userId,$story),403);
            abort_unless(trim($data['message'])!=='',422);
            $message=DirectMessage::create(['conversation_id'=>$locked->id,'user_id'=>$userId,'message'=>trim($data['message']),'story_id'=>$story->id,'client_message_id'=>$data['client_message_id'],'request_hash'=>$hash]);
            $locked->update(['is_request'=>false]);
            DirectConversationParticipant::where('conversation_id',$locked->id)->update(['hidden_at'=>null]);
            DirectConversationParticipant::where('conversation_id',$locked->id)->where('user_id',$userId)->update(['last_read_at'=>now()]);
            app(\App\Services\StoryNotifications::class)->enqueue($story,'reply',$userId,(int)$other->user_id,'reply:'.$message->id,['message_id'=>$message->id]);
            $created=true; return $message;
        },3);
        $message->load(['user:id,name,username,avatar_url,profile_image,role','replyTo.user:id,name']);
        return response()->json($this->formatMessage($message),$created?201:200);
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

        app(\App\Services\StoryNotifications::class)->readConversation((int)$conversation->id,$userId);
        $this->publishReadEvent($conversation->id, $userId);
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
            ->filter(fn ($row) => empty($row['is_group']) && !empty($row['last_message']))
            ->map(fn ($row) => (int) $row['participant']['id'])
            ->flip();
        $rows = $rows->filter(fn ($row) => !empty($row['is_group']) || !empty($row['last_message']) || !$withMessages->has((int) $row['participant']['id']));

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
        if (!$conversation->is_group && (!$otherParticipant || !$otherParticipant->user)) {
            return [];
        }

        if (!$conversation->is_group && $this->hasBlockingRelation($myUserId, (int) $otherParticipant->user->id)) {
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
            'is_group' => (bool) $conversation->is_group,
            'name' => $conversation->name,
            'avatar_url' => $conversation->avatar_path ? Storage::disk('public')->url($conversation->avatar_path) : null,
            'is_muted' => (bool) $myParticipant?->is_muted,
            'member_count' => $participantRows->count(),
            'participant' => $conversation->is_group ? [
                'id' => 'group-'.$conversation->id, 'name' => $conversation->name,
                'role' => 'group', 'avatar_url' => $conversation->avatar_path ? Storage::disk('public')->url($conversation->avatar_path) : null, 'is_online' => false,
            ] : [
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
        // Group membership can change while a client is subscribed. Fetch content through the authorized API.
        if (DirectConversation::whereKey($conversationId)->where('is_group', true)->exists()) {
            $this->publishAbly("dm:conversation:{$conversationId}", 'message', ['conversation_id' => $conversationId, 'refresh' => true]);
            return;
        }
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
            'reply_to_id' => $message->reply_to_id ? (int) $message->reply_to_id : null,
            'reply_to' => $this->formatReplyPreview($message),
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
            ->where('is_muted', false)
            ->pluck('user_id');

        if ($participantIds->isEmpty()) {
            return;
        }

        $senderName = (string) ($message->user?->name ?: 'Bir kullanıcı');
        $senderAvatar = $message->user?->avatar_url ?: $message->user?->profile_image;
        $conversation = DirectConversation::find($conversationId);
        $title = $conversation?->is_group ? $conversation->name : $senderName . ' sana mesaj gönderdi';
        $body = $this->messagePreview($message);
        $data = [
            'type' => 'direct_message',
            'notification_type' => 'direct_message',
            'is_group' => (bool) $conversation?->is_group,
            'group_name' => $conversation?->is_group ? $conversation->name : null,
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

    /** Istemciye giden tek bicim: silinen mesajin icerigi gizlenir, yanit onizlemesi eklenir. */
    private function formatMessage(DirectMessage $message): array
    {
        $deleted = (bool) $message->deleted_at;

        return [
            'id' => (int) $message->id,
            'conversation_id' => (int) $message->conversation_id,
            'user_id' => (int) $message->user_id,
            'user' => $message->user ? [
                'id' => (int) $message->user->id,
                'name' => $message->user->name,
                'username' => $message->user->username,
                'avatar_url' => $message->user->avatar_url,
                'profile_image' => $message->user->profile_image,
                'role' => $message->user->role,
            ] : null,
            'message' => $deleted ? '' : (string) $message->message,
            'attachment_type' => $deleted ? null : $message->attachment_type,
            'attachment_name' => $deleted ? null : $message->attachment_name,
            'attachment_size' => $deleted ? null : $message->attachment_size,
            'attachment_url' => $deleted ? null : $message->attachment_url,
            'reply_to_id' => $message->reply_to_id ? (int) $message->reply_to_id : null,
            'reply_to' => $this->formatReplyPreview($message),
            'is_deleted' => $deleted,
            'created_at' => $message->created_at?->toISOString(),
        ];
    }

    private function formatReplyPreview(DirectMessage $message): ?array
    {
        if (!$message->reply_to_id) {
            return null;
        }

        $reply = $message->relationLoaded('replyTo') ? $message->replyTo : DirectMessage::query()->find($message->reply_to_id);
        if (!$reply || (int) $reply->conversation_id !== (int) $message->conversation_id) {
            return null;
        }

        $text = $reply->deleted_at ? 'Bu mesaj silindi' : (string) $reply->message;

        return [
            'id' => (int) $reply->id,
            'user_id' => (int) $reply->user_id,
            'message' => (string) $text,
            'sender_name' => $reply->user?->name,
            'attachment_type' => $reply->deleted_at ? null : $reply->attachment_type,
            'attachment_url' => $reply->deleted_at ? null : $reply->attachment_url,
            'is_deleted' => (bool) $reply->deleted_at,
        ];
    }

    private function publishReadEvent(int $conversationId, int $readerUserId): void
    {
        $this->publishAbly("dm:conversation:{$conversationId}", 'read', [
            'conversation_id' => $conversationId,
            'user_id' => $readerUserId,
            'read_at' => Carbon::now()->toISOString(),
        ]);
    }

    /** Kendi mesajini herkesten sil (icerik ve ek temizlenir, "Bu mesaj silindi" kalir). */
    public function deleteMessage(Request $request, DirectConversation $conversation, DirectMessage $message)
    {
        $userId = (int) $request->user()->id;
        if (!$this->isParticipant($conversation->id, $userId)) {
            return response()->json(['message' => 'Bu sohbete erişim yok.'], 403);
        }

        if ((int) $message->conversation_id !== (int) $conversation->id) {
            return response()->json(['message' => 'Mesaj bu sohbete ait değil.'], 404);
        }

        if ((int) $message->user_id !== $userId) {
            return response()->json(['message' => 'Yalnızca kendi mesajını silebilirsin.'], 403);
        }

        if (!$message->deleted_at) {
            if ($message->attachment_path) {
                Storage::disk('public')->delete($message->attachment_path);
            }

            $message->forceFill([
                'message' => '',
                'attachment_path' => null,
                'attachment_type' => null,
                'attachment_name' => null,
                'attachment_size' => null,
                'deleted_at' => now(),
            ])->save();

            $this->publishAbly("dm:conversation:{$conversation->id}", 'message_deleted', [
                'id' => (int) $message->id,
                'conversation_id' => (int) $conversation->id,
            ]);
            $this->publishConversationUpdatedForParticipants($conversation->id);
        }

        return response()->json(['status' => 'deleted', 'id' => (int) $message->id]);
    }

    private function messagePreview(?DirectMessage $message): ?string
    {
        if (!$message) {
            return null;
        }

        if ($message->deleted_at) {
            return 'Bu mesaj silindi';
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
