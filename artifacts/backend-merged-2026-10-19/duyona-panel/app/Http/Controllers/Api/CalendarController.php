<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CalendarSlot;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class CalendarController extends Controller
{
    private function extractBlockedRangesFromSchedule(?array $schedule): array
    {
        $ranges = $schedule['__blocked_ranges'] ?? $schedule['blocked_ranges'] ?? $schedule['blocked_time_ranges'] ?? [];

        return collect(is_array($ranges) ? $ranges : [])
            ->map(function ($item, $index) {
                $dayKey = trim((string) ($item['dayKey'] ?? $item['day'] ?? ''));
                $startHour = (int) ($item['startHour'] ?? -1);
                $endHour = (int) ($item['endHour'] ?? -1);

                if ($dayKey === '' || $startHour < 0 || $startHour > 23 || $endHour < 1 || $endHour > 24 || $endHour <= $startHour) {
                    return null;
                }

                return [
                    'id' => (string) ($item['id'] ?? ($dayKey . '-' . $startHour . '-' . $endHour . '-' . $index)),
                    'dayKey' => $dayKey,
                    'startHour' => $startHour,
                    'endHour' => $endHour,
                    'note' => trim((string) ($item['note'] ?? '')),
                ];
            })
            ->filter()
            ->values()
            ->all();
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'start' => 'required|date',
            'end' => 'required|date',
        ]);

        $slots = CalendarSlot::where('user_id', $user->id)
            ->whereBetween('date', [$data['start'], $data['end']])
            ->get()
            ->map(function ($slot) {
                return [
                    'date' => $slot->date->format('Y-m-d'),
                    'hour' => $slot->hour,
                    'status' => $slot->status,
                    'client_name' => $slot->client_name,
                    'note' => $slot->note,
                ];
            });

        return response()->json($slots);
    }

    public function store(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
            'status' => 'required|in:available,unavailable,busy,off',
            'client_name' => 'nullable|string|max:255',
            'note' => 'nullable|string',
        ]);

        if ($data['status'] === 'busy' && empty($data['client_name'])) {
            return response()->json(['message' => 'Randevu için isim soyisim gerekli.'], 422);
        }

        if ($data['status'] === 'available') {
            CalendarSlot::where('user_id', $user->id)
                ->where('date', $data['date'])
                ->where('hour', $data['hour'])
                ->delete();

            return response()->json(['message' => 'Saat müsait olarak işaretlendi.']);
        }

        CalendarSlot::updateOrCreate(
            [
                'user_id' => $user->id,
                'date' => $data['date'],
                'hour' => $data['hour'],
            ],
            [
                'status' => $data['status'],
                'client_name' => $data['client_name'] ?? null,
                'note' => $data['note'] ?? null,
            ]
        );

        return response()->json(['message' => 'Saat güncellendi.']);
    }

    public function getWorkingHours(Request $request)
    {
        $user = $request->user();
        return response()->json([
            'working_hours' => $user->working_hours_schedule ?? null,
            'work_start' => $user->work_start ?? 9,
            'work_end' => $user->work_end ?? 18,
            'available_weekdays' => $user->available_weekdays ?? [1, 2, 3, 4, 5],
            'blocked_time_ranges' => $this->extractBlockedRangesFromSchedule($user->working_hours_schedule ?? null),
        ]);
    }

    public function saveWorkingHours(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'working_hours' => 'required|array',
        ]);

        $schedule = is_array($data['working_hours']) ? $data['working_hours'] : [];
        $blockedRanges = $this->extractBlockedRangesFromSchedule($schedule);

        // Gün haritası: frontend key (Pzt/Sal/Çar/Per/Cum/Cmt/Paz) → ISO weekday number
        $gunMap = ['Pzt' => 1, 'Sal' => 2, 'Car' => 3, 'Çar' => 3, 'Per' => 4, 'Cum' => 5, 'Cmt' => 6, 'Paz' => 7];
        $aktifGunler = [];
        $tumBas = [];
        $tumBit = [];
        foreach ($schedule as $key => $val) {
            if (!is_array($val)) continue;
            $weekday = $gunMap[$key] ?? null;
            if (!$weekday) continue;
            if (!empty($val['aktif'])) {
                $aktifGunler[] = $weekday;
                if (!empty($val['bas'])) $tumBas[] = (int) explode(':', $val['bas'])[0];
                if (!empty($val['bit'])) $tumBit[] = (int) explode(':', $val['bit'])[0];
            }
        }

        $user->update([
            'working_hours_schedule' => $schedule,
            'available_weekdays' => array_values(array_unique($aktifGunler)),
            'work_start' => !empty($tumBas) ? min($tumBas) : $user->work_start,
            'work_end' => !empty($tumBit) ? max($tumBit) : $user->work_end,
        ]);

        return response()->json([
            'message' => 'Çalışma saatleri kaydedildi.',
            'working_hours' => $schedule,
            'available_weekdays' => $user->fresh()->available_weekdays,
            'blocked_time_ranges' => $blockedRanges,
        ]);
    }
}
