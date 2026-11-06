<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

class StoryArchiveController extends Controller
{
    private function archived(int $owner): Builder
    {
        return Story::where('user_id', $owner)->where('created_at', '<=', now())
            ->where(fn ($query) => $query->where('expires_at', '<=', now())->orWhere('created_at', '<=', now()->subDay()));
    }

    public function index(Request $request)
    {
        $data = $request->validate([
            'month' => 'nullable|date_format:Y-m',
            'timezone' => 'required|timezone',
            'memories' => 'nullable|boolean',
        ]);
        $query = $this->archived($request->user()->id)->whereNull('moderated_at');
        $today = Carbon::now($data['timezone'])->startOfDay();
        if ($data['memories'] ?? false) {
            $oldest = $query->min('created_at');
            $firstYear = $oldest ? Carbon::parse($oldest)->setTimezone($data['timezone'])->year : $today->year;
            $query->where(function ($days) use ($today, $firstYear) {
                $days->whereRaw('1 = 0');
                for ($year = $today->year - 1; $year >= $firstYear; $year--) {
                    $day = $today->copy()->year($year);
                    if ($day->month !== $today->month) {
                        continue;
                    }
                    $days->orWhere(fn ($range) => $range
                        ->where('created_at', '>=', $day->copy()->setTimezone(config('app.timezone')))
                        ->where('created_at', '<', $day->copy()->addDay()->setTimezone(config('app.timezone'))));
                }
            });
        } elseif (!empty($data['month'])) {
            $start = Carbon::createFromFormat('!Y-m', $data['month'], $data['timezone']);
            $query->where('created_at', '>=', $start->copy()->setTimezone(config('app.timezone')))
                ->where('created_at', '<', $start->copy()->addMonth()->setTimezone(config('app.timezone')));
        }
        $days = (clone $query)->pluck('created_at')->map(fn ($createdAt) =>
            Carbon::parse($createdAt)->setTimezone($data['timezone'])->day)->unique()->values();
        $rows = $query->select(['id', 'created_at', 'media_type', 'cover_storage_path'])
            ->orderByDesc('id')->cursorPaginate(60);

        return response()->json([
            'days' => $days,
            'items' => collect($rows->items())->map(fn (Story $story) => [
                'id' => $story->id,
                'created_at' => $story->created_at->toISOString(),
                'media_type' => $story->media_type,
                'has_cover' => (bool) $story->cover_storage_path,
            ]),
            'next_cursor' => $rows->nextCursor()?->encode(),
        ])->header('Cache-Control', 'private, no-store');
    }

    public function media(Request $request, int $story, string $kind, StoryPublishingController $publishing)
    {
        $item = $this->archived($request->user()->id)->whereNull('moderated_at')->findOrFail($story);

        return $publishing->mediaResponse($item, $kind);
    }

    public function destroy(Request $request)
    {
        $data = $request->validate(['ids' => 'required|array|min:1|max:100', 'ids.*' => 'required|integer|min:1|distinct']);
        $owner = $request->user()->id;
        DB::transaction(function () use ($owner, $data) {
            User::whereKey($owner)->lockForUpdate()->firstOrFail();
            $items = $this->archived($owner)->whereKey($data['ids'])->lockForUpdate()->get();
            abort_unless($items->count() === count($data['ids']), 404);
            foreach ($items as $item) {
                $item->delete();
            }
        }, 3);

        return response()->json(['status' => 'deleted']);
    }

    public function reshare(Request $request, int $story, StoryPublishingController $publishing)
    {
        $data = $request->validate(['request_id' => 'required|string|regex:/^[a-z0-9-]{16,48}$/D']);
        $owner = $request->user()->id;
        $key = 'archive:'.$story.':'.$data['request_id'];
        $id = DB::transaction(function () use ($owner, $story, $key, $publishing) {
            User::whereKey($owner)->lockForUpdate()->firstOrFail();
            $source = $this->archived($owner)->whereNull('moderated_at')->lockForUpdate()->findOrFail($story);
            $previous = Story::where('user_id', $owner)->where('sequence_id', $key)->first();
            if ($previous) {
                abort_if($previous->moderated_at, 404);
                return $previous->id;
            }
            if ($source->reshare_source) {
                abort_unless(app(\App\Services\StoryResharing::class)->target($owner, $source->reshare_source, $owner), 403,
                    'Hikâyenin asıl kaynağı yeniden paylaşılamıyor.');
            }
            [$disk, $path] = $publishing->mediaLocation($source, 'media');
            $copy = $source->replicate(['sequence_id', 'sequence_index', 'chain_root_id']);
            // Keep the original audience and media. Fresh interactions avoid reviving old widget results.
            $copy->forceFill([
                'expires_at' => now()->addDay(),
                'sequence_id' => $key,
                'sequence_index' => 0,
                'media_disk' => $disk,
                'media_storage_path' => $path,
            ])->save();

            return $copy->id;
        }, 3);

        return response()->json(['story_id' => $id]);
    }
}
