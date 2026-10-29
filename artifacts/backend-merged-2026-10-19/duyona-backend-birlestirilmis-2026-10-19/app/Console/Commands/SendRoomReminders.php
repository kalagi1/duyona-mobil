<?php

namespace App\Console\Commands;

use App\Models\Room;
use App\Models\RoomReminder;
use App\Models\UserNotification;
use Illuminate\Console\Command;
use App\Http\Controllers\Api\RoomController;
use Illuminate\Support\Carbon;

class SendRoomReminders extends Command
{
    protected $signature = 'rooms:send-reminders';

    protected $description = 'Planlanan sohbet odalari icin 5 dakika kala bildirim gonderir';

    public function handle(): int
    {
        $this->info('Kategori bazli oda bildirimi aktif; diger planli oda push bildirimleri pasif.');
        return self::SUCCESS;
    }
}
