<?php

namespace Database\Seeders;

use App\Models\Appointment;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class ActivateZehraAppointmentSeeder extends Seeder
{
    public function run(): void
    {
        $client = User::query()->where('username', 'zehrasenaislamoglu')->first();

        if (!$client) {
            $this->command?->warn('zehrasenaislamoglu kullanıcısı bulunamadı.');
            return;
        }

        $appointment = Appointment::query()
            ->where('client_user_id', $client->id)
            ->whereIn('status', ['scheduled', 'confirmed'])
            ->latest('date')
            ->latest('start_time')
            ->first();

        if (!$appointment) {
            $this->command?->warn('Güncellenecek aktif randevu bulunamadı.');
            return;
        }

        $joinableStart = Carbon::now('Europe/Istanbul')->addMinutes(30)->second(0);

        $appointment->update([
            'date' => $joinableStart->toDateString(),
            'start_time' => $joinableStart->format('H:i'),
            'status' => 'confirmed',
            'cancelled_at' => null,
            'cancelled_by_user_id' => null,
            'cancellation_reason' => null,
            'refund_amount' => null,
            'refund_status' => 'none',
            'rescheduled_at' => null,
            'rescheduled_from_date' => null,
            'rescheduled_from_time' => null,
            'completed_by_psychologist_at' => null,
            'completion_requested_at' => null,
            'completed_by_client_confirmed_at' => null,
            'completed_by_client_at' => null,
        ]);

        $this->command?->info("Appointment {$appointment->id} {$appointment->date} {$appointment->start_time} olarak güncellendi.");
    }
}
