<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class AblyTokenController extends Controller
{
    public function token(Request $request)
    {
        $key = env('ABLY_API_KEY');
        if (!$key) {
            return response()->json(['message' => 'Ably anahtarı bulunamadı.'], 500);
        }

        $parts = explode(':', $key, 2);
        if (count($parts) !== 2) {
            return response()->json(['message' => 'Ably anahtar formatı hatalı.'], 500);
        }

        [$keyName, $keySecret] = $parts;
        $keyName = trim($keyName);
        $keySecret = trim($keySecret);

        $userId = optional($request->user())->id;
        if (!$userId) {
            return response()->json(['message' => 'Kullanıcı bulunamadı.'], 401);
        }

        $clientId = 'user-' . $userId;
        $channels=[];
        foreach(\App\Models\DirectConversationParticipant::where('user_id',$userId)->pluck('conversation_id') as$id)$channels['dm:conversation:'.$id]=['publish','subscribe','presence'];
        $channels['dm:user:'.$userId]=['subscribe'];
        $capability = json_encode([...$channels,
            'appointment:*' => ['publish', 'subscribe', 'history', 'presence'],
            'shadow:*' => ['publish', 'subscribe', 'history', 'presence'],
            'games:*' => ['publish', 'subscribe', 'history', 'presence'],
            // Story invalidations contain no content and are recipient-scoped.
            'notifications:user:'.$userId => ['subscribe'],
            'room:*' => ['publish', 'subscribe', 'history', 'presence'],
            'complaints:*' => ['subscribe', 'history'],
            'posts:*' => ['subscribe', 'history'],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        $timestamp = (int) round(microtime(true) * 1000);

        $response = Http::withBasicAuth($keyName, $keySecret)
            ->post("https://rest.ably.io/keys/{$keyName}/requestToken", [
                'keyName' => $keyName,
                'clientId' => $clientId,
                'capability' => $capability,
                'timestamp' => $timestamp,
            ]);

        if (!$response->successful()) {
            return response()->json([
                'message' => 'Ably token oluşturulamadı.',
                'error' => $response->json() ?: $response->body(),
            ], $response->status());
        }

        return response()->json($response->json());
    }
}
