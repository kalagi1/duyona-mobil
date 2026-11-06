<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GameScore;
use Illuminate\Http\Request;

class GameScoreController extends Controller
{
    private const ALLOWED_GAMES = ['2048', 'snake', 'color_therapy', 'memory', 'stroop'];

    public function index(Request $request)
    {
        $scores = GameScore::query()
            ->where('user_id', $request->user()->id)
            ->get()
            ->keyBy('game')
            ->map(function (GameScore $score) {
                return [
                    'game' => $score->game,
                    'best_score' => (int) $score->best_score,
                    'last_score' => (int) $score->last_score,
                    'payload' => $score->payload ?? [],
                    'updated_at' => optional($score->updated_at)?->toISOString(),
                ];
            });

        return response()->json($scores);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'game' => 'required|string|in:' . implode(',', self::ALLOWED_GAMES),
            'best_score' => 'required|integer|min:0',
            'payload' => 'nullable|array',
        ]);

        $userId = $request->user()->id;
        $incomingBest = (int) $data['best_score'];

        $score = GameScore::query()->updateOrCreate(
            ['user_id' => $userId, 'game' => $data['game']],
            [
                'best_score' => \DB::raw("GREATEST(COALESCE(best_score, 0), {$incomingBest})"),
                'last_score' => max(0, (int) data_get($data, 'payload.last_score', $incomingBest)),
                'payload' => json_encode($data['payload'] ?? []),
            ]
        );

        $score->refresh();

        return response()->json([
            'message' => 'Oyun skoru kaydedildi.',
            'score' => [
                'game' => $score->game,
                'best_score' => (int) $score->best_score,
                'last_score' => (int) $score->last_score,
                'payload' => $score->payload ?? [],
                'updated_at' => optional($score->updated_at)?->toISOString(),
            ],
        ]);
    }
}
