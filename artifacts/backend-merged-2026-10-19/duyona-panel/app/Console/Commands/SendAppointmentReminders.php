<?php

namespace App\Console\Commands;

use App\Models\Appointment;
use App\Models\NotificationDispatch;
use App\Services\NetgsmSmsService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

class SendAppointmentReminders extends Command
{
    protected $signature = 'appointments:send-reminders';

    protected $description = 'Web randevulari icin yalnizca SMS hatirlatmasi gonderir; mobil push olusturmaz';

    public function handle(NetgsmSmsService $sms): int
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
                // Mobil uygulamada randevu akisi olmadigi icin 1 gun push'u uretilmez.
            }

            if ($start->between($hourWindowStart, $hourWindowEnd)) {
                $this->sendSmsReminder($appointment, $sms);
            }
        }

        $this->info('Randevu hatirlatma gonderimi tamamlandi.');
        return self::SUCCESS;
    }

    private function sendSmsReminder(Appointment $appointment, NetgsmSmsService $sms): void
    {
        $start = Carbon::parse($appointment->date . ' ' . $appointment->start_time);
        $dateText = $start->translatedFormat('d F Y');
        $timeText = $start->format('H:i');
        $psychologistName = optional($appointment->psychologist)->name ?? 'psikolog';
        $clientName = optional($appointment->client)->name ?? 'danışan';
        if ($appointment->client && $appointment->client->phone && $appointment->client_user_id) {
            $key="appointment-sms:{$appointment->id}:client";
            if (!NotificationDispatch::query()->where('user_id',$appointment->client_user_id)->where('dedupe_key',$key)->exists()) {
                try {
                    $sms->sendMessage(
                        (string) $appointment->client->phone,
                        "Hatirlatma: 1 saat sonra {$psychologistName} ile randevunuz var ({$timeText}). Duyona"
                    );
                    NotificationDispatch::create(['user_id'=>$appointment->client_user_id,'category'=>'service','dedupe_key'=>$key,'source_type'=>'appointment','source_id'=>$appointment->id]);
                } catch (\Throwable $e) {
                }
            }
        }

        if ($appointment->psychologist && $appointment->psychologist->phone && $appointment->user_id) {
            $key="appointment-sms:{$appointment->id}:psychologist";
            if (!NotificationDispatch::query()->where('user_id',$appointment->user_id)->where('dedupe_key',$key)->exists()) {
                try {
                    $sms->sendMessage(
                        (string) $appointment->psychologist->phone,
                        "Hatirlatma: 1 saat sonra {$clientName} ile seansiniz var ({$timeText}). Duyona"
                    );
                    NotificationDispatch::create(['user_id'=>$appointment->user_id,'category'=>'service','dedupe_key'=>$key,'source_type'=>'appointment','source_id'=>$appointment->id]);
                } catch (\Throwable $e) {
                }
            }
        }
    }
}
