<?php

namespace App\Console\Commands;

use App\Models\Appointment;
use App\Models\UserNotification;
use App\Services\ExpoPushService;
use App\Services\NetgsmSmsService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

class SendAppointmentReminders extends Command
{
    protected $signature = 'appointments:send-reminders';

    protected $description = 'Randevu 1 gun ve 1 saat hatirlatmalarini DB + push + SMS olarak gonderir';

    public function handle(ExpoPushService $push, NetgsmSmsService $sms): int
    {
        $now = Carbon::now();
        $dayWindowStart = $now->copy()->addHours(23)->addMinutes(55);
        $dayWindowEnd = $now->copy()->addDay()->addMinutes(5);
        $hourWindowStart = $now->copy()->addMinutes(55);
        $hourWindowEnd = $now->copy()->addMinutes(65);

        $appointments = Appointment::with(['psychologist:id,name,phone', 'client:id,name,phone'])
            ->where('status', 'scheduled')
            ->whereNull('cancelled_at')
            ->whereNull('completed_by_psychologist_at')
            ->whereDate('date', '>=', $now->toDateString())
            ->whereDate('date', '<=', $now->copy()->addDays(2)->toDateString())
            ->get();

        foreach ($appointments as $appointment) {
            try {
                $start = Carbon::parse($appointment->date . ' ' . $appointment->start_time);
            } catch (\Throwable $e) {
                continue;
            }

            if ($start->isPast()) {
                continue;
            }

            $createdAt = $appointment->created_at ? Carbon::parse($appointment->created_at) : null;

            if (
                $start->between($dayWindowStart, $dayWindowEnd)
                && $createdAt
                && $createdAt->lte($start->copy()->subDay())
            ) {
                $this->sendReminderForScope($appointment, 'day', $push, null);
            }

            if ($start->between($hourWindowStart, $hourWindowEnd)) {
                $this->sendReminderForScope($appointment, 'hour', $push, $sms);
            }
        }

        $this->info('Randevu hatirlatma gonderimi tamamlandi.');
        return self::SUCCESS;
    }

    private function sendReminderForScope(Appointment $appointment, string $scope, ExpoPushService $push, ?NetgsmSmsService $sms = null): void
    {
        $start = Carbon::parse($appointment->date . ' ' . $appointment->start_time);
        $dateText = $start->translatedFormat('d F Y');
        $timeText = $start->format('H:i');
        $scopeLabel = $scope === 'day' ? '1 gün' : '1 saat';
        $psychologistName = optional($appointment->psychologist)->name ?? 'psikolog';
        $clientName = optional($appointment->client)->name ?? 'danışan';

        if ($appointment->client_user_id && !$this->reminderAlreadySent((int) $appointment->client_user_id, (int) $appointment->id, $scope, 'client')) {
            $push->createNotification(
                (int) $appointment->client_user_id,
                'Randevu hatırlatması',
                "{$scopeLabel} sonra {$psychologistName} ile randevunuz var ({$dateText} {$timeText}).",
                [
                    'type' => 'appointment_reminder',
                    'appointment_id' => (int) $appointment->id,
                    'reminder_scope' => $scope,
                    'recipient_role' => 'client',
                ],
                true,
                ['channelId' => 'reminders']
            );
        }

        if ($appointment->user_id && !$this->reminderAlreadySent((int) $appointment->user_id, (int) $appointment->id, $scope, 'psychologist')) {
            $push->createNotification(
                (int) $appointment->user_id,
                'Randevu hatırlatması',
                "{$scopeLabel} sonra {$clientName} ile randevunuz var ({$dateText} {$timeText}).",
                [
                    'type' => 'appointment_reminder',
                    'appointment_id' => (int) $appointment->id,
                    'reminder_scope' => $scope,
                    'recipient_role' => 'psychologist',
                ],
                true,
                ['channelId' => 'reminders']
            );
        }

        if ($scope === 'hour' && $sms) {
            if ($appointment->client && $appointment->client->phone) {
                try {
                    $sms->sendMessage(
                        (string) $appointment->client->phone,
                        "Hatirlatma: 1 saat sonra {$psychologistName} ile randevunuz var ({$timeText}). Duyona"
                    );
                } catch (\Throwable $e) {
                }
            }

            if ($appointment->psychologist && $appointment->psychologist->phone) {
                try {
                    $sms->sendMessage(
                        (string) $appointment->psychologist->phone,
                        "Hatirlatma: 1 saat sonra {$clientName} ile seansiniz var ({$timeText}). Duyona"
                    );
                } catch (\Throwable $e) {
                }
            }
        }
    }

    private function reminderAlreadySent(int $userId, int $appointmentId, string $scope, string $recipientRole): bool
    {
        return UserNotification::query()
            ->where('user_id', $userId)
            ->where('data->type', 'appointment_reminder')
            ->where('data->appointment_id', $appointmentId)
            ->where('data->reminder_scope', $scope)
            ->where('data->recipient_role', $recipientRole)
            ->exists();
    }
}
