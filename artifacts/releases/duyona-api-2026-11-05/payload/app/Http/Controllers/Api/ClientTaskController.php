<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClientTask;
use App\Models\ClientTaskCompletion;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\ExpoPushService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class ClientTaskController extends Controller
{
    /**
     * Psikologun tüm danışanlarına verdiği ödevleri getir (danışan bazlı gruplanmış)
     */
    public function allForPsychologist(Request $request)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $tasks = ClientTask::with(['client:id,name', 'completions'])
            ->where('psychologist_id', $user->id)
            ->orderByDesc('created_at')
            ->get();

        // Danışan bazlı grupla
        $grouped = $tasks->groupBy('client_user_id')->map(function ($clientTasks, $clientId) {
            $client = $clientTasks->first()->client;
            $odevler = $clientTasks->map(function ($task) {
                $lastCompletion = $task->completions->sortByDesc('date')->first();
                return [
                    'id' => (string) $task->id,
                    'baslik' => $task->title,
                    'aciklama' => $task->description ?? '',
                    'tip' => $task->frequency === 'daily' ? 'gunluk' : 'haftalik',
                    'yapildi' => $lastCompletion?->completed ?? false,
                    'tarih' => $lastCompletion?->date?->format('d M') ?? '',
                    'verilenTarih' => $task->created_at->format('d M Y'),
                ];
            })->values();

            return [
                'danisanId' => (string) $clientId,
                'danisan' => $client->name ?? 'Danışan',
                'initials' => collect(explode(' ', $client->name ?? 'D'))->map(fn ($n) => mb_substr($n, 0, 1))->join(''),
                'toplam' => $clientTasks->count(),
                'odevler' => $odevler->where('yapildi', false)->values(),
                'gecmis' => $odevler->where('yapildi', true)->values(),
            ];
        })->values();

        return response()->json($grouped);
    }

    public function indexForPsychologist(Request $request, User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $tasks = ClientTask::with(['completions' => function ($q) use ($client) {
                $q->where('user_id', $client->id)
                  ->orderByDesc('date');
            }])
            ->where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->orderByDesc('created_at')
            ->get();

        $result = $tasks->map(function ($task) {
            return [
                'id' => $task->id,
                'title' => $task->title,
                'description' => $task->description,
                'frequency' => $task->frequency,
                'start_date' => $task->start_date?->toDateString(),
                'end_date' => $task->end_date?->toDateString(),
                'completions' => $task->completions->map(function ($c) {
                    return [
                        'date' => $c->date?->toDateString(),
                        'completed' => $c->completed,
                    ];
                }),
            ];
        });

        return response()->json($result);
    }

    public function storeForPsychologist(Request $request, User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'nullable|string|max:2000',
            'frequency' => 'required|in:daily,weekly',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
        ]);

        $task = ClientTask::create([
            'psychologist_id' => $user->id,
            'client_user_id' => $client->id,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'frequency' => $data['frequency'],
            'start_date' => $data['start_date'] ?? null,
            'end_date' => $data['end_date'] ?? null,
        ]);

        $taskNotificationData = [
            'type' => 'task_assigned',
            'task_id' => $task->id,
            'frequency' => $task->frequency,
        ];

        UserNotification::create([
            'user_id' => $client->id,
            'title' => 'Yeni ödev atandı',
            'body' => $task->title,
            'data' => $taskNotificationData,
            'is_read' => false,
        ]);

        app(ExpoPushService::class)->sendPushToUser(
            (int) $client->id,
            'Yeni ödev atandı',
            $task->title,
            $taskNotificationData,
            false,
            ['channelId' => 'reminders']
        );

        return response()->json($task, 201);
    }

    public function indexForClient(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'frequency' => 'required|in:daily,weekly',
            'date' => 'required|date',
        ]);

        $dateObj = Carbon::parse($data['date']);
        $date = $dateObj->toDateString();
        $frequency = $data['frequency'];

        $tasks = ClientTask::where('client_user_id', $user->id)
            ->where('frequency', $frequency)
            ->where(function ($q) use ($date) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $date);
            })
            ->where(function ($q) use ($date) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $date);
            })
            ->orderBy('created_at')
            ->get();

        $rangeStart = $frequency === 'weekly'
            ? $dateObj->copy()->subWeeks(3)->startOfWeek(Carbon::MONDAY)
            : $dateObj->copy()->subDays(6);
        $rangeEnd = $frequency === 'weekly'
            ? $dateObj->copy()->endOfWeek(Carbon::SUNDAY)
            : $dateObj->copy();

        $completionsForDate = ClientTaskCompletion::where('user_id', $user->id)
            ->where('date', $date)
            ->get()
            ->keyBy('task_id');

        $history = ClientTaskCompletion::where('user_id', $user->id)
            ->whereBetween('date', [$rangeStart->toDateString(), $rangeEnd->toDateString()])
            ->orderBy('date')
            ->get()
            ->groupBy('task_id');

        $result = $tasks->map(function ($task) use ($completionsForDate, $history) {
            $completed = $completionsForDate->get($task->id)?->completed ?? false;
            $taskHistory = $history->get($task->id, collect())->map(function ($c) {
                return [
                    'date' => $c->date?->toDateString(),
                    'completed' => $c->completed,
                ];
            })->values();
            return [
                'id' => $task->id,
                'title' => $task->title,
                'description' => $task->description,
                'frequency' => $task->frequency,
                'completed' => $completed,
                'history' => $taskHistory,
            ];
        });

        return response()->json($result);
    }

    public function complete(Request $request, ClientTask $task)
    {
        $user = $request->user();
        if ($task->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'date' => 'required|date',
            'completed' => 'required|boolean',
        ]);

        $date = Carbon::parse($data['date'])->toDateString();
        $today = Carbon::today()->toDateString();
        if ($date !== $today) {
            return response()->json(['message' => 'Geçmiş günler için ödev işaretlenemez.'], 422);
        }

        $completion = ClientTaskCompletion::updateOrCreate(
            [
                'task_id' => $task->id,
                'user_id' => $user->id,
                'date' => $date,
            ],
            [
                'completed' => $data['completed'],
            ]
        );

        return response()->json($completion);
    }

    public function showForClient(Request $request, ClientTask $task)
    {
        $user = $request->user();
        if ($task->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        return response()->json($task);
    }
}
