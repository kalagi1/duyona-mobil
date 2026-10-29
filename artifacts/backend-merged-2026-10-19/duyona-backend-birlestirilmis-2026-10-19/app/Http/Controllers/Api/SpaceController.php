<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Space;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Redis;

class SpaceController extends Controller
{
    public function create(Request $req){
        $space = Space::create([
            'host_id' => $req->user()->id,
            'title' => $req->title ?? 'Untitled Space',
            'status' => 'live'
        ]);


        $spaceId = $space->id;


        // Redis sets for quick membership
        Redis::sadd("space:{$spaceId}:speakers", $req->user()->id);
        Redis::sadd("space:{$spaceId}:listeners", $req->user()->id);


        return response()->json(['space_id'=>$spaceId, 'space'=>$space]);
    }


    public function join(Request $req)
    {
        $spaceId = $req->space_id;
        Redis::sadd("space:{$spaceId}:listeners", $req->user()->id);
        return response()->json(['joined'=>true]);
    }


        public function leave(Request $req)
        {
        $spaceId = $req->space_id;
        Redis::srem("space:{$spaceId}:listeners", $req->user()->id);
        Redis::srem("space:{$spaceId}:speakers", $req->user()->id);
        return response()->json(['left'=>true]);
        }


        public function raiseHand(Request $req)
        {
        $spaceId = $req->space_id;
        Redis::sadd("space:{$spaceId}:hands", $req->user()->id);
        return response()->json(['hand_raised'=>true]);
        }


        public function grantSpeaker(Request $req)
        {
        $spaceId = $req->space_id;
        $userId = $req->user_id; // host tarafından verilir
        Redis::srem("space:{$spaceId}:hands", $userId);
        Redis::sadd("space:{$spaceId}:speakers", $userId);
        return response()->json(['granted'=>true]);
        }


        public function issueRoomToken(Request $req)
        {
        // Kısa ömürlü room token - socket server doğrular
        $req->validate(['space_id' => 'required']);
        $payload = [
        'user_id' => $req->user()->id,
        'space_id' => $req->space_id,
        'exp' => time() + 60 * 10 // 10 dakika
        ];


        // Basit HMAC token (dilersen JWT kütüphanesi kullan)
        $secret = env('ROOM_TOKEN_SECRET', 'replace_with_secret');
        $token = hash_hmac('sha256', json_encode($payload), $secret);


        // Redis'te kısa süreli doğrulama kaydı
        Redis::setex("roomtoken:{$token}", 60*10, json_encode($payload));


        return response()->json(['token'=>$token]);
        }
}
