<?php

namespace App\Console\Commands;

use App\Models\ClientTask;
use App\Models\ClientTaskCompletion;
use App\Models\UserNotification;
use App\Models\User;
use App\Services\ExpoPushService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

class SendTaskReminders extends Command
{
    protected $signature = 'tasks:send-reminders {scope : daily|weekly|mood}';

    protected $description = 'Gunluk, haftalik gorev ve ruh hali hatirlatma push bildirimleri gonderir';

    public function handle(ExpoPushService $push): int
    {
        $scope = (string) $this->argument('scope');
        $today = Carbon::today();

        if ($scope === 'daily') {
            $this->sendDailyReminders($push, $today);
        }

        if ($scope === 'weekly') {
            $this->sendWeeklyReminders($push, $today);
        }

        if ($scope === 'mood') {
            $this->sendMoodReminders($push, $today);
        }

        $this->info('Gorev hatirlatma gonderimi tamamlandi.');
        return self::SUCCESS;
    }

    private function sendDailyReminders(ExpoPushService $push, Carbon $today): void
    {
        $todayKey = $today->toDateString();

        $tasks = ClientTask::with('client:id,name')
            ->where('frequency', 'daily')
            ->where(function ($q) use ($todayKey) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $todayKey);
            })
            ->where(function ($q) use ($todayKey) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $todayKey);
            })
            ->get()
            ->filter(function (ClientTask $task) use ($todayKey) {
                $completion = ClientTaskCompletion::query()
                    ->where('task_id', $task->id)
                    ->where('user_id', $task->client_user_id)
                    ->where('date', $todayKey)
                    ->first();

                return !$completion || !$completion->completed;
            })
            ->groupBy('client_user_id');

        foreach ($tasks as $clientUserId => $clientTasks) {
            $firstTask = $clientTasks->first();
            if (!$firstTask || $this->taskReminderAlreadySent((int) $clientUserId, 'task_daily_reminder', $todayKey)) {
                continue;
            }

            $count = $clientTasks->count();
            $body = $count > 1
                ? "Bugünkü {$count} görevin seni bekliyor."
                : 'Bugünkü görevini unutma.';

            $push->createNotification(
                (int) $clientUserId,
                'Görevini unutma',
                $body,
                [
                    'type' => 'task_daily_reminder',
                    'task_id' => (int) $firstTask->id,
                    'frequency' => 'daily',
                    'date' => $todayKey,
                ],
                true,
                ['channelId' => 'reminders']
            );
        }
    }

    private function sendWeeklyReminders(ExpoPushService $push, Carbon $today): void
    {
        $todayKey = $today->toDateString();
        $weekStart = $today->copy()->startOfWeek(Carbon::MONDAY)->toDateString();
        $weekEnd = $today->copy()->endOfWeek(Carbon::SUNDAY)->toDateString();
        $weekKey = $weekStart . ':' . $weekEnd;

        $tasks = ClientTask::with('client:id,name')
            ->where('frequency', 'weekly')
            ->where(function ($q) use ($todayKey) {
                $q->whereNull('start_date')->orWhere('start_date', '<=', $todayKey);
            })
            ->where(function ($q) use ($todayKey) {
                $q->whereNull('end_date')->orWhere('end_date', '>=', $todayKey);
            })
            ->get()
            ->filter(function (ClientTask $task) use ($weekStart, $weekEnd) {
                $completion = ClientTaskCompletion::query()
                    ->where('task_id', $task->id)
                    ->where('user_id', $task->client_user_id)
                    ->whereBetween('date', [$weekStart, $weekEnd])
                    ->where('completed', true)
                    ->exists();

                return !$completion;
            })
            ->groupBy('client_user_id');

        foreach ($tasks as $clientUserId => $clientTasks) {
            $firstTask = $clientTasks->first();
            if (!$firstTask || $this->taskReminderAlreadySent((int) $clientUserId, 'task_weekly_reminder', $weekKey)) {
                continue;
            }

            $push->createNotification(
                (int) $clientUserId,
                'Haftalık görevini unutma',
                'Bu haftaki görevini henüz tamamlamadın.',
                [
                    'type' => 'task_weekly_reminder',
                    'task_id' => (int) $firstTask->id,
                    'frequency' => 'weekly',
                    'week_key' => $weekKey,
                ],
                true,
                ['channelId' => 'reminders']
            );
        }
    }

    private function sendMoodReminders(ExpoPushService $push, Carbon $today): void
    {
        $todayKey = $today->toDateString();

        $userIds = User::query()
            ->whereIn('role', ['client', 'psychologist'])
            ->pluck('id')
            ->filter()
            ->unique()
            ->values();

        foreach ($userIds as $userId) {
            if ($this->taskReminderAlreadySent((int) $userId, 'mood_daily_reminder', $todayKey)) {
                continue;
            }

            $push->createNotification(
                (int) $userId,
                'Ruh halini yazmayı unutma',
                'Bugün ki ruhundan geçenleri yazmayı unutma.',
                [
                    'type' => 'mood_daily_reminder',
                    'date' => $todayKey,
                ],
                true,
                ['channelId' => 'reminders']
            );
        }
    }

    private function taskReminderAlreadySent(int $userId, string $type, string $key): bool
    {
        $query = UserNotification::query()
            ->where('user_id', $userId)
            ->where('data->type', $type);

        if ($type === 'task_daily_reminder' || $type === 'mood_daily_reminder') {
            $query->where('data->date', $key);
        } else {
            $query->where('data->week_key', $key);
        }

        return $query->exists();
    }
}
