<?php

namespace App\Http\Controllers\Api\Room\Controllers;

use App\Http\Controllers\Api\Room\Resources\RoomResource;
use App\Http\Controllers\Api\Room\Services\RoomService;
use App\Http\Controllers\Controller;
use App\Models\Room;
use App\Models\RoomCategory;
use App\Models\RoomTag;
use Firebase\JWT\JWT;
use GuzzleHttp\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Response;
use Illuminate\Support\Str;
use Livekit\RoomService as LivekitRoomService;
use Livekit\RoomServiceClient;
use Throwable;

class RoomController extends Controller
{
    private $service;

    public function __construct(RoomService $service)
    {
        $this->service = $service;
    }

    public function getActiveRooms(){
        $activeRooms = $this->service->getActiveRooms();

        return Response::json(RoomResource::collection($activeRooms),200);
    }

    public function getRoom($roomId){
        $room = $this->service->getRoomByRoomId($roomId);


        return Response::json(new RoomResource($room),200);
    }

    public function getToken(Request $request)
    {
        $apiKey = env('VIDEOSDK_API_KEY');
        $secretKey = env('VIDEOSDK_SECRET_KEY');

        $payload = [
            'apikey' => $apiKey,
            'permissions' => ['allow_join', 'allow_mod', 'ask_join'], // izinler
            'exp' => time() + (10 * 60) // 10 dakika geçerli
        ];

        $jwt = JWT::encode($payload, $secretKey, 'HS256');

        return response()->json(['token' => $jwt]);
    }

    

    public function getTokenFunc()
    {
        $apiKey = env('VIDEOSDK_API_KEY');
        $secretKey = env('VIDEOSDK_SECRET_KEY');

        $payload = [
            'apikey' => $apiKey,
            'permissions' => ['allow_join', 'allow_mod', 'ask_join'], // izinler
            'exp' => time() + (10 * 60) // 10 dakika geçerli
        ];

        $jwt = JWT::encode($payload, $secretKey, 'HS256');

        return $jwt;
    }

    public function createRoom(Request $request){
        $request->validate([
            "room_title" => "required",
            "category" => "required",
            "selectedTags" => "required",
            "selectedFriends" => "nullable",
        ]);
        
        try{
            $now = time();

            $payload = [
                'iss' => env('LIVEKIT_API_KEY'),
                'nbf' => $now,
                'exp' => $now + 60,
                'video' => [
                    'roomCreate' => true,
                ],
            ];

            $token = JWT::encode(
                $payload,
                env('LIVEKIT_API_SECRET'),
                'HS256'
            );

            $roomName = 'room_' . Str::uuid();

            $client = new Client([
                'base_uri' => env('LIVEKIT_URL'),
                'timeout'  => 10,
            ]);

            $response = $client->post('/v1/rooms', [
                'headers' => [
                    'Authorization' => 'Bearer ' . $token,
                    'Content-Type'  => 'application/json',
                ],
                'json' => [
                    'name' => $roomName,
                    'empty_timeout' => 600,
                    'max_participants' => 50,
                ],
            ]);
            return $request->all();
            if($response->getBody() == "OK"){
                return Room::create([
                    "room_id" => $roomName,
                    "room_title" => $request->input('room_title'),
                    "description" => $request->input('description'),
                    "category_id" => $request->input('category'),
                    "user_id" => Auth::guard("sanctum")->user()->id,
                    "tags" => $request->input('selectedTags'),
                    "is_ended" => 0
                ]);
            }
            
        }catch(Throwable $e){
            return $e->getMessage();
        }
    }

    public function getCategories(){
        $categories = RoomCategory::select(DB::raw('id as value , title as label'))->get();

        return Response::json($categories);
    }

    public function getTags(Request $request){
        $tags = RoomTag::where('category_id',$request->input('category_id'))->get();

        return Response::json($tags);
    }

    public function getSessionIdByRoom($roomId)
    {
        $token = $this->getTokenFunc();

        $response = Http::withHeaders([
            'Authorization' => $token,
        ])->get("https://api.videosdk.live/v2/sessions/?roomId=$roomId&customRoomId=$roomId&page=1&perPage=20");

        if ($response->successful() && !empty($response['data'])) {
            // Aktif veya son oturumun sessionId’si
            $sessionId = $response['data'][0]['id']; 
            $response = Http::withHeaders([
                'Authorization' => $token,
            ])->get("https://api.videosdk.live/v2/sessions/$sessionId/participants?page=1&perPage=20");
            
            if ($response->successful() && !empty($response['data'])) {
                // Katılımcılar
                $participants = $response['data']['participants'];
                return response()->json([
                    'status' => true,
                    'sessionId' => $sessionId,
                    'participants' => $participants,
                ]);
            }
        } else {
            return response()->json([
                'status' => false,
                'message' => 'No session found for this room',
                'response' => $response->json(),
            ]);
        }
    }
    
}
