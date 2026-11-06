<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\LivekitSetting;
use App\Models\Room;
use App\Models\UserNotification;
use App\Services\ExpoPushService;
use Illuminate\Support\Carbon;
use Illuminate\Http\Request;
use Agence104\LiveKit\AccessToken;
use Agence104\LiveKit\AccessTokenOptions;
use Agence104\LiveKit\VideoGrant;

class LivekitTokenController extends Controller
{
    public function __construct(
        private readonly ExpoPushService $expoPushService,
    ) {
    }

    public function token(Request $request)
    {
        $data = $request->validate([
            'room_id' => 'required|string|max:255',
            'display_name' => 'nullable|string|max:255',
        ]);

        $settings = LivekitSetting::first();
        if (!$settings) {
            return response()->json(['message' => 'LiveKit ayarları eksik.'], 422);
        }

        if (!class_exists(AccessToken::class)) {
            return response()->json(['message' => 'LiveKit SDK kurulmamış.'], 500);
        }

        $user = $request->user();
        $identity = (string) $user->id;
        $name = $data['display_name'] ?? $user->name;
        $avatar = $user->avatar_url ? url('/storage/' . $user->avatar_url) : null;
        $profileImage = $user->profile_image ? url('/storage/' . $user->profile_image) : null;
        $room = Room::query()
            ->select(['room_id', 'user_id', 'id', 'created_at', 'is_ended', 'ended_reason', 'owner_left_at'])
            ->where('room_id', $data['room_id'])
            ->first();
        if ($room?->isDemoRoom()) {
            app(\App\Services\DemoLiveRoomService::class)->expire($room);
            if (!$room->isOpenDemoRoom()) return response()->json(['message' => 'Deneme odasının süresi doldu.'], 410);
        }
        $ttl = $room?->isDemoRoom()
            ? max(1, $room->demoExpiresAt()->getTimestamp() - now()->getTimestamp())
            : ($settings->token_ttl ?? 3600);
        $isAdmin = $room && (int) $room->user_id === (int) $user->id ? 1 : 0;

        $options = (new AccessTokenOptions())
            ->setIdentity($identity)
            ->setName($name)
            ->setTtl($ttl)
            ->setMetadata(json_encode([
                'avatar_url' => $avatar,
                'profile_image' => $profileImage,
                'isAdmin' => $isAdmin,
            ]));

        $token = (new AccessToken($settings->api_key, $settings->api_secret, $options))
            ->setGrant((new VideoGrant())->setRoomJoin(true)->setRoomName($data['room_id']))
            ->toJwt();

        $this->notifyOtherParticipantIfAppointmentRoom($data['room_id'], $user->id);

        return response()->json([
            'token' => $token,
            'ws_url' => $settings->ws_url,
        ]);
    }

    private function notifyOtherParticipantIfAppointmentRoom(string $roomId, int $joinedUserId): void
    {
        if (!preg_match('/^appointment-(\d+)$/', $roomId, $matches)) {
            return;
        }

        $appointmentId = (int) ($matches[1] ?? 0);
        if ($appointmentId <= 0) {
            return;
        }

        $appointment = Appointment::query()
            ->with(['psychologist:id,name', 'client:id,name'])
            ->find($appointmentId);

        if (!$appointment) {
            return;
        }

        $isPsychologist = (int) $appointment->user_id === $joinedUserId;
        $isClient = (int) $appointment->client_user_id === $joinedUserId;

        if (!$isPsychologist && !$isClient) {
            return;
        }

        $recipientId = $isPsychologist
            ? (int) $appointment->client_user_id
            : (int) $appointment->user_id;

        if ($recipientId <= 0) {
            return;
        }

        $joinedUserName = $isPsychologist
            ? (optional($appointment->psychologist)->name ?: 'Psikolog')
            : (optional($appointment->client)->name ?: 'Danışan');

        $joinedRole = $isPsychologist ? 'psychologist' : 'client';

        $alreadySent = UserNotification::query()
            ->where('user_id', $recipientId)
            ->where('data->type', 'appointment_participant_joined')
            ->where('data->appointment_id', $appointmentId)
            ->where('data->joined_user_id', $joinedUserId)
            ->where('created_at', '>=', Carbon::now()->subHours(12))
            ->exists();

        if ($alreadySent) {
            return;
        }

        $dateText = Carbon::parse($appointment->date)->translatedFormat('d F Y');
        $timeText = (string) $appointment->start_time;

        $this->expoPushService->createNotification(
            $recipientId,
            'Seans hazır',
            "{$joinedUserName} {$dateText} saat {$timeText} seansına bağlandı.",
            [
                'type' => 'appointment_participant_joined',
                'appointment_id' => $appointmentId,
                'joined_user_id' => $joinedUserId,
                'joined_role' => $joinedRole,
            ],
            true,
            ['channelId' => 'reminders']
        );
    }
}
