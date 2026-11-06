<?php

namespace App\Console\Commands;

use App\Http\Controllers\Api\RoomController;
use Illuminate\Console\Command;

class SendRoomReminders extends Command
{
    protected $signature = 'rooms:send-reminders';

    protected $description = 'Planlanan sohbet odalari icin baslangica 10 dakika kala rezerve edenlere ve oda sahibine bildirim gonderir';

    public function handle(): int
    {
        $sent = app(RoomController::class)->sendReservationReminders();
        $this->info("Gonderilen bildirim: {$sent}");

        return self::SUCCESS;
    }
}
