<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserMoodEntry;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class UserMoodEntryController extends Controller
{
    private const ALLOWED_MOODS = [
        'great' => 0,
        'good' => 1,
        'calm' => 2,
        'tired' => 3,
        'anxious' => 4,
        'low' => 5,
    ];

    public function index(Request $request)
    {
        $items = UserMoodEntry::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('recorded_on')
            ->orderByDesc('id')
            ->get()
            ->map(fn (UserMoodEntry $entry) => $this->transformEntry($entry))
            ->values();

        return response()->json([
            'items' => $items,
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'mood_key' => 'required|string|in:' . implode(',', array_keys(self::ALLOWED_MOODS)),
            'note' => 'required|string|max:300',
            'recorded_on' => 'nullable|date',
        ]);

        $recordedOn = Carbon::parse($validated['recorded_on'] ?? now()->toDateString())->toDateString();
        $moodKey = $validated['mood_key'];

        $entry = UserMoodEntry::query()->updateOrCreate(
            [
                'user_id' => $request->user()->id,
                'recorded_on' => $recordedOn,
            ],
            [
                'mood_key' => $moodKey,
                'mood_value' => self::ALLOWED_MOODS[$moodKey],
                'note' => trim($validated['note']),
            ]
        );

        return response()->json([
            'message' => 'Ruh hali kaydı güncellendi.',
            'item' => $this->transformEntry($entry->fresh()),
        ]);
    }

    private function transformEntry(UserMoodEntry $entry): array
    {
        return [
            'id' => $entry->id,
            'mood_key' => $entry->mood_key,
            'mood_value' => $entry->mood_value,
            'note' => $entry->note,
            'recorded_on' => optional($entry->recorded_on)->toDateString(),
            'created_at' => optional($entry->created_at)?->toISOString(),
            'updated_at' => optional($entry->updated_at)?->toISOString(),
        ];
    }
}
