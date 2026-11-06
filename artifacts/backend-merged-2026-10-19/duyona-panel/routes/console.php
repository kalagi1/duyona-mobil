<?php

use App\Console\Commands\CloseStaleRoomsCommand;
use App\Console\Commands\SendAppointmentReminders;
use App\Console\Commands\ProcessMarketplacePayouts;
use App\Console\Commands\SendRoomReminders;
use App\Console\Commands\SendAutomatedNotifications;
use App\Console\Commands\SendScheduledCampaigns;
use App\Console\Commands\SendTaskReminders;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Web randevulari: mobil push olmadan yalnizca SMS hatirlatmasi.
Schedule::command(SendAppointmentReminders::class)
    ->everyTenMinutes()
    ->withoutOverlapping();

// Close rooms in background if owner absence exceeds timeout.
Schedule::command(CloseStaleRoomsCommand::class)
    ->everyMinute()
    ->withoutOverlapping();

Schedule::command(ProcessMarketplacePayouts::class)
    ->dailyAt('09:00')
    ->withoutOverlapping();

// Planli oda hatirlatmalari — her dakika kontrol et
Schedule::command(SendRoomReminders::class)
    ->everyMinute()
    ->withoutOverlapping();

Schedule::command(SendAutomatedNotifications::class)
    ->hourly()
    ->withoutOverlapping();

Schedule::command(SendScheduledCampaigns::class)
    ->everyMinute()
    ->withoutOverlapping();

// Gunluk gorev hatirlatmalari
Schedule::command('tasks:send-reminders daily')
    ->dailyAt('12:00')
    ->withoutOverlapping();

// Haftalik gorev hatirlatmalari
Schedule::command('tasks:send-reminders weekly')
    ->dailyAt('12:15')
    ->withoutOverlapping();


\Illuminate\Support\Facades\Schedule::command('stories:prune-uploads')->daily();

Schedule::command('notifications:deliver-stories')->everyMinute()->withoutOverlapping();
// Ruh hali hatirlatmasi
Schedule::command('tasks:send-reminders mood')
    ->dailyAt('21:00')
    ->withoutOverlapping();
