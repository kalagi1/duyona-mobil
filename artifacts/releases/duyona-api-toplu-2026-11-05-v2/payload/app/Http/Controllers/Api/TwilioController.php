<?php

namespace App\Http\Controllers\Api;

use Agence104\LiveKit\AccessToken;
use Agence104\LiveKit\AccessTokenOptions;
use Agence104\LiveKit\RoomServiceClient;
use Agence104\LiveKit\VideoGrant;
use App\Http\Controllers\Controller;
use App\Models\User;
use Firebase\JWT\JWT;
use GuzzleHttp\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Livekit\TrackSource;

class TwilioController extends Controller
{
    public function generateVideoToken(Request $request)
    {
        $participantName = $request->input('username');
        $roomName = $request->query('room', 'deneme12');
        $isAdmin = (int) $request->input('isAdmin') === 1;
        $user = Auth::guard("sanctum")->user();
        // Token options
        $tokenOptions = (new AccessTokenOptions())
            ->setIdentity($participantName)
            ->setMetadata(json_encode([
                'isAdmin' => $isAdmin ? 1 : 0,
            ]));

        // Video grant
        $videoGrant = (new VideoGrant())
            ->setRoomJoin()
            ->setRoomName($roomName);

        // ADMIN ise yetkileri aç
        if ($isAdmin) {
            $videoGrant
                ->setRoomAdmin(true)
                ->setCanSubscribe(true)
                ->setCanPublishData(true);
        }

        // USER ise mic kapalı başlasın (frontend kontrol eder)
        if (!$isAdmin) {
        }

        $token = (new AccessToken(
            env('LIVEKIT_API_KEY'),
            env('LIVEKIT_API_SECRET')
        ))
            ->init($tokenOptions)
            ->setGrant($videoGrant)
            ->toJwt();

        return response()->json([
            'token' => $token,
            'room' => $roomName,
            'identity' => $participantName,
            'isAdmin' => $isAdmin,
            "user" => $user,
            "asd" => $user
        ]);
    }

    private function livekitJwt()
    {
        $now = time();

        $payload = [
            "iss" => env('LIVEKIT_API_KEY'),
            "sub" => "server",
            "nbf" => $now - 10,
            "exp" => $now + 300,
            "video" => [
                "roomAdmin" => true
            ]
        ];

        return JWT::encode(
            $payload,
            env('LIVEKIT_API_SECRET'),
            'HS256'
        );
    }

    private function livekitClient()
    {
        return new Client([
            'base_uri' => env('LIVEKIT_URL'),
            'headers' => [
                'Authorization' => 'Bearer ' . $this->livekitJwt(),
                'Content-Type'  => 'application/json',
            ],
        ]);
    }

    public function listParticipants($room)
    {
        $client = $this->livekitClient();

        $response = $client->post(
            '/twirp/livekit.RoomService/ListParticipants',
            [
                'json' => [
                    'room' => $room
                ]
            ]
        );

        return json_decode($response->getBody(), true)['participants'] ?? [];
    }

    private function getMicTrackSid($room, $identity)
    {
        $participants = $this->listParticipants($room);

        $participant = collect($participants)
            ->firstWhere('identity', $identity);

        if (!$participant) {
            throw new \Exception('Participant bulunamadı');
        }

        $micTrack = collect($participant['tracks'] ?? [])
            ->firstWhere('source', 'microphone');

        if (!$micTrack) {
            throw new \Exception('Microphone track yok');
        }

        return $micTrack['sid'];
    }

    // public function mute(Request $request)
    // {
    //     $room = $request->room;
    //     $identity = $request->identity;

    //     $trackSid = $this->getMicTrackSid($room, $identity);

    //     $client = $this->livekitClient();

    //     $client->post(
    //         '/twirp/livekit.RoomService/MutePublishedTrack',
    //         [
    //             'json' => [
    //                 'room'      => $room,
    //                 'identity'  => $identity,
    //                 'trackSid'  => $trackSid,
    //                 'muted'     => true
    //             ]
    //         ]
    //     );

    //     return response()->json([
    //         'success' => true
    //     ]);
    // }

    public function mute(Request $request)
    {
        $room = $request->room;
        $identity = $request->identity;

        $client = new RoomServiceClient(
            "https://duyona-ia8oh2zl.livekit.cloud",
            env('LIVEKIT_API_KEY'),
            env('LIVEKIT_API_SECRET')
        );

        // ✅ response
        $response = $client->listParticipants($room);

        // ✅ protobuf getter
        $participants = $response->getParticipants();

        // 🎯 participant bul
        $target = collect($participants)->first(function ($p) use ($identity) {
            return $p->getIdentity() === $identity;
        });

        if (!$target) {
            return response()->json([
                'error' => 'Participant bulunamadı',
            ], 404);
        }

        // 🎤 mic track bul
        $micTrack = collect($target->getTracks())->first(function ($t) {
            return $t->getSource() === TrackSource::MICROPHONE;
        });

        if (!$micTrack) {
            return response()->json([
                'error' => 'Mikrofon track bulunamadı',
            ], 404);
        }

        // 🔇 mute
        $client->mutePublishedTrack(
            $room,
            $identity,
            $micTrack->getSid(),
            true
        );

        return response()->json([
            'success' => true,
            'message' => 'Kullanıcı mikrofonu kapatıldı',
        ]);
    }

    public function kick(Request $request)
    {
        $room = $request->room;
        $identity = $request->identity;

        Http::post('http://localhost:3000/emit', [
            'event' => 'user_kicked',
            'room'  => "user_{$identity}", // 👈 private channel
            'payload' => [
                'room' => $room,
                'reason' => 'Admin tarafından odadan atıldınız',
            ],
        ]);
        // $client = new RoomServiceClient(
        //     "https://duyona-ia8oh2zl.livekit.cloud",
        //     env('LIVEKIT_API_KEY'),
        //     env('LIVEKIT_API_SECRET')
        // );

        // try {
        //     $client->removeParticipant($room, $identity);

        //     Http::post('http://localhost:3000/emit', [
        //         'event' => 'user_kicked',
        //         'room'  => "user_{$identity}", // 👈 private channel
        //         'payload' => [
        //             'room' => $room,
        //             'reason' => 'Admin tarafından odadan atıldınız',
        //         ],
        //     ]);
        //     return response()->json([
        //         'success' => true,
        //         'message' => 'Kullanıcı odadan atıldı',
        //     ]);
        // } catch (\Throwable $e) {
        //     return response()->json([
        //         'success' => false,
        //         'error' => $e->getMessage(),
        //     ], 500);
        // }
    }
}
