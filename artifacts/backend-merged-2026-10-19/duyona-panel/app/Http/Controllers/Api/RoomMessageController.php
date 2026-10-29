<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Room;
use App\Models\RoomMessage;
use Illuminate\Http\Request;

class RoomMessageController extends Controller
{
    public function index(Request $request, string $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        $since = $request->query('since');
        $query = RoomMessage::with('user:id,name,profile_image')
            ->where('room_id', $room->id)
            ->orderBy('created_at');

        if ($since) {
            try {
                $query->where('id', '>', (int) $since);
            } catch (\Throwable $e) {
                // ignore
            }
        } else {
            $query->latest('id')->limit(100);
        }

        $messages = $query->get()->sortBy('id')->values()->map(function (RoomMessage $m) use ($room) {
            return [
                'id' => $m->id,
                'room_id' => $room->room_id,
                'user_id' => $m->user_id,
                'user_name' => $m->user->name ?? 'Kullanıcı',
                'profile_image' => $m->user->profile_image ? 'storage/' . $m->user->profile_image : null,
                'message' => $m->message,
                'is_moderator' => (bool) $m->is_moderator,
                'created_at' => $m->created_at?->toIso8601String(),
            ];
        });

        return response()->json([
            'messages' => $messages,
            'last_id' => $messages->last()['id'] ?? null,
        ]);
    }

    public function store(Request $request, string $roomId)
    {
        $room = Room::where('room_id', $roomId)->firstOrFail();

        if ($room->is_ended) {
            return response()->json(['message' => 'Oda kapatılmış.'], 422);
        }

        $user = $request->user();

        if ($user->is_banned || $user->is_suspended) {
            return response()->json(['message' => 'Hesabınız kısıtlanmış durumda.'], 403);
        }

        $data = $request->validate([
            'message' => 'required|string|max:1000',
        ]);
        $isModerator = $room->user_id === $user->id;

        $message = RoomMessage::create([
            'room_id' => $room->id,
            'user_id' => $user->id,
            'message' => trim($data['message']),
            'is_moderator' => $isModerator,
        ]);

        $payload = [
            'id' => $message->id,
            'room_id' => $room->room_id,
            'user_id' => $user->id,
            'user_name' => $user->name,
            'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
            'message' => $message->message,
            'is_moderator' => (bool) $message->is_moderator,
            'created_at' => $message->created_at->toIso8601String(),
        ];

        return response()->json($payload, 201);
    }
}
