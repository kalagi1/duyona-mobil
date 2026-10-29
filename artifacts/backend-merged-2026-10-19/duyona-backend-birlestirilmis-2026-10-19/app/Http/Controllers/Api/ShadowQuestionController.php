<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\IceBreakerQuestion;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class ShadowQuestionController extends Controller
{
    private const ROOM_QUESTION_KEY = 'shadow:room:question:';

    public function next(Request $request, string $roomId)
    {
        $lastId = Cache::get(self::ROOM_QUESTION_KEY . $roomId);

        $query = IceBreakerQuestion::query()->where('is_active', true);
        if ($lastId) {
            $query->where('id', '!=', $lastId);
        }

        $question = $query->inRandomOrder()->first();
        if (!$question) {
            $question = IceBreakerQuestion::query()
                ->where('is_active', true)
                ->inRandomOrder()
                ->first();
        }

        if (!$question) {
            return response()->json(['message' => 'Aktif soru bulunamadı.'], 404);
        }

        Cache::put(self::ROOM_QUESTION_KEY . $roomId, $question->id, 3600);

        $payload = [
            'id' => $question->id,
            'text' => $question->text,
        ];

        $this->publishQuestion($roomId, $payload);

        return response()->json($payload);
    }

    private function publishQuestion(string $roomId, array $payload): void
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
        $channel = 'shadow:room:' . $roomId;

        Http::asJson()
            ->withBasicAuth($keyName, $keySecret)
            ->post("https://rest.ably.io/channels/{$channel}/messages", [
                'name' => 'question:update',
                'data' => $payload,
            ])
            ->throwIfServerError();
    }
}
