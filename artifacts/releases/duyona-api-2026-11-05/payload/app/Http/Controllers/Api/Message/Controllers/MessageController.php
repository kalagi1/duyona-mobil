<?php

namespace App\Http\Controllers\Api\Message\Controllers;

use App\Http\Controllers\Api\User\Repositories\UserRepository;
use App\Http\Controllers\Api\User\Resources\UserResource;
use App\Http\Controllers\Controller;
use App\Models\Message;
use App\Models\User;
use GuzzleHttp\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Response;
use Carbon\Carbon;

class MessageController extends Controller
{
    public function updatePresence(Request $request)
    {
        $user = Auth::guard('sanctum')->user();
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Yetkisiz erişim',
            ], 401);
        }

        $isOnline = filter_var($request->input('is_online', true), FILTER_VALIDATE_BOOL);
        $user->is_online = $isOnline;
        $user->last_seen_at = Carbon::now();
        $user->save();

        return response()->json([
            'success' => true,
            'is_online' => (bool) $user->is_online,
            'last_seen_at' => $user->last_seen_at,
        ]);
    }

    public function getPresence($userId)
    {
        $user = User::find($userId);

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Kullanıcı bulunamadı',
            ], 404);
        }

        return response()->json([
            'success' => true,
            'user_id' => $user->id,
            'is_online' => (bool) $user->is_online,
            'last_seen_at' => $user->last_seen_at,
        ]);
    }

    public function send(Request $r){
        $sender = Auth::guard('sanctum')->user();
        $receiver = app()->make(UserRepository::class)->getUserByUsername($r->receiverUsername);
        $msg = Message::create([
            'sender_id'=>$sender->id,
            'receiver_id'=>$receiver->id,
            'message'=>$r->message
        ]);

        // Socket sunucusuna emit için HTTP isteği at
        $client = new Client();
        $socketServer = config('app.socket_server', env('SOCKET_SERVER'));
        try{
            $client->post($socketServer . '/emit', [
                'json' => [
                    'event' => 'private_message',
                    'room' => "user_{$receiver->id}",
                    'payload' => [
                        'senderId' => $sender->id,
                        'message' => $r->message,
                        'message_id' => $msg->id,
                        'created_at' => $msg->created_at,
                        "receiver" => $receiver,
                        "sender" => $sender
                    ],
                ],
            ]);
        } catch (\Exception $e){
            // hata logla ama mesaj DB'de kayıtlı
        }

        return response()->json($msg);
    }

    public function conversation($username, Request $r){
        $receiver = app()->make(UserRepository::class)->getUserByUsername($username);
        $withUser = $receiver->id;
        $userId = Auth::guard('sanctum')->user()->id;
        Message::where(function($q) use($userId,$withUser){
            $q->where('sender_id',$userId)->where('receiver_id',$withUser);
        })->orWhere(function($q) use($userId,$withUser){
            $q->where('sender_id',$withUser)->where('receiver_id',$userId);
        })->update([
            "is_viewed" => 1
        ]);
        $messages = Message::with('receiver')->where(function($q) use($userId,$withUser){
            $q->where('sender_id',$userId)->where('receiver_id',$withUser);
        })->orWhere(function($q) use($userId,$withUser){
            $q->where('sender_id',$withUser)->where('receiver_id',$userId);
        })->orderBy('created_at')->get();
        return response()->json($messages);
    }

    public function index()
    {
        $userId = Auth::guard('sanctum')->id();

        $conversations = Message::select(
                DB::raw('
                    CASE 
                        WHEN sender_id = ' . $userId . ' THEN receiver_id
                        ELSE sender_id
                    END as user_id
                '),
                DB::raw('MAX(id) as last_message_id')
            )
            ->where(function ($query) use ($userId) {
                $query->where('sender_id', $userId)
                    ->orWhere('receiver_id', $userId);
            })
            ->groupBy('user_id')
            ->orderByDesc('last_message_id')
            ->get();

        $data = $conversations->map(function ($item) use ($userId) {
            $message = Message::with(['sender', 'receiver'])->find($item->last_message_id);
            $otherUser = $message->sender_id == $userId ? $message->receiver : $message->sender;

            // 👇 Görüntülenmemiş mesaj sayısı
            $unreadCount = Message::where('sender_id', $message->sender_id == $userId ? $message->receiver_id : $message->sender_id)
                ->where('receiver_id', $userId)
                ->where('is_viewed', 0)
                ->count();

            return [
                'user' => $otherUser,
                'last_message' => $message->message,
                'is_viewed' => $message->is_viewed,
                'created_at' => $message->created_at,
                'unread_count' => $unreadCount, // 👈 Yeni alan
                'is_online' => (bool) optional($otherUser)->is_online,
                'last_seen_at' => optional($otherUser)->last_seen_at,
            ];
        });

        return response()->json($data);
    }
}
