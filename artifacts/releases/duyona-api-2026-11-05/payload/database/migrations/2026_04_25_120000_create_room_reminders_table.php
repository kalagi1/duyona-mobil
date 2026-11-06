<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('room_reminders')) {
            Schema::create('room_reminders', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->foreignId('room_id')->constrained('rooms')->cascadeOnDelete();
                $table->timestamp('reminder_sent_at')->nullable();
                $table->string('created_via')->nullable();
                $table->timestamps();
                $table->unique(['user_id', 'room_id']);
            });
        }

        Schema::table('rooms', function (Blueprint $table) {
            if (!Schema::hasColumn('rooms', 'host_reminder_sent_at')) {
                $table->timestamp('host_reminder_sent_at')->nullable()->after('scheduled_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (Schema::hasColumn('rooms', 'host_reminder_sent_at')) {
                $table->dropColumn('host_reminder_sent_at');
            }
        });

        Schema::dropIfExists('room_reminders');
    }
};
