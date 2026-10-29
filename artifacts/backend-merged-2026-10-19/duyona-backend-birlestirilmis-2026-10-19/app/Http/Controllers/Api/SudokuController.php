<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SudokuLevel;
use App\Models\SudokuProgress;
use App\Services\SudokuGenerator;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class SudokuController extends Controller
{
    public function levels(Request $request)
    {
        $difficulty = $request->query('difficulty', 'easy');
        $this->validateDifficulty($difficulty);

        $levels = SudokuLevel::query()
            ->where('difficulty', $difficulty)
            ->orderBy('level_number')
            ->get();
        if ($levels->isEmpty()) {
            $generated = app(SudokuGenerator::class)->generate($difficulty);
            $level = SudokuLevel::create([
                'difficulty' => $difficulty,
                'level_number' => 1,
                'puzzle' => $generated['puzzle'],
                'solution' => $generated['solution'],
            ]);
            $levels = collect([$level]);
        }

        $progress = SudokuProgress::query()
            ->where('user_id', $request->user()->id)
            ->whereIn('sudoku_level_id', $levels->pluck('id'))
            ->get()
            ->keyBy('sudoku_level_id');

        $data = $levels->map(function ($level) use ($progress) {
            $p = $progress->get($level->id);
            return [
                'id' => $level->id,
                'level_number' => $level->level_number,
                'difficulty' => $level->difficulty,
                'completed' => $p?->status === 'completed',
            ];
        });

        return response()->json($data);
    }

    public function start(Request $request, SudokuGenerator $generator)
    {
        $data = $request->validate([
            'difficulty' => 'required|string',
            'level_number' => 'nullable|integer|min:1',
        ]);

        $difficulty = $data['difficulty'];
        $this->validateDifficulty($difficulty);

        $levelNumber = $data['level_number'] ?? null;
        if ($levelNumber) {
            $level = SudokuLevel::query()
                ->where('difficulty', $difficulty)
                ->where('level_number', $levelNumber)
                ->first();
        } else {
            $level = null;
        }

        if (!$level) {
            $lastNumber = SudokuLevel::query()
                ->where('difficulty', $difficulty)
                ->max('level_number');
            $nextNumber = $levelNumber ?? (($lastNumber ?? 0) + 1);
            $generated = $generator->generate($difficulty);

            $level = SudokuLevel::create([
                'difficulty' => $difficulty,
                'level_number' => $nextNumber,
                'puzzle' => $generated['puzzle'],
                'solution' => $generated['solution'],
            ]);
        }

        $progress = SudokuProgress::query()
            ->where('user_id', $request->user()->id)
            ->where('sudoku_level_id', $level->id)
            ->first();

        if ($progress && $progress->status === 'completed') {
            return response()->json(['message' => 'Bu seviye zaten tamamlandı.'], 409);
        }

        if (!$progress) {
            $progress = SudokuProgress::create([
                'user_id' => $request->user()->id,
                'sudoku_level_id' => $level->id,
                'status' => 'started',
                'started_at' => Carbon::now(),
                'mistakes' => 0,
                'lives_remaining' => 3,
            ]);
        } else {
            $progress->update([
                'status' => 'started',
                'started_at' => $progress->started_at ?? Carbon::now(),
            ]);
        }

        return response()->json([
            'progress_id' => $progress->id,
            'level_id' => $level->id,
            'level_number' => $level->level_number,
            'difficulty' => $level->difficulty,
            'puzzle' => $this->toMatrix($level->puzzle),
            'solution' => $this->toMatrix($level->solution),
            'lives' => $progress->lives_remaining,
        ]);
    }

    public function complete(Request $request, SudokuProgress $progress)
    {
        $user = $request->user();
        if ($progress->user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'duration_seconds' => 'required|integer|min:0',
            'mistakes' => 'required|integer|min:0',
            'lives_remaining' => 'required|integer|min:0|max:3',
        ]);

        $progress->update([
            'status' => 'completed',
            'completed_at' => Carbon::now(),
            'duration_seconds' => $data['duration_seconds'],
            'mistakes' => $data['mistakes'],
            'lives_remaining' => $data['lives_remaining'],
        ]);

        return response()->json([
            'message' => 'Tamamlandı',
            'progress' => $progress,
        ]);
    }

    private function validateDifficulty(string $difficulty): void
    {
        if (!in_array($difficulty, ['easy', 'medium', 'hard'], true)) {
            throw new \Illuminate\Http\Exceptions\HttpResponseException(
                response()->json(['message' => 'Geçersiz zorluk.'], 422)
            );
        }
    }

    private function toMatrix(array $flat): array
    {
        $grid = [];
        for ($r = 0; $r < 9; $r++) {
            $row = [];
            for ($c = 0; $c < 9; $c++) {
                $row[] = (int) ($flat[$r * 9 + $c] ?? 0);
            }
            $grid[] = $row;
        }
        return $grid;
    }
}
