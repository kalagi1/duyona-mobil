<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (!Schema::hasColumn('rooms', 'join_window_opened_at')) {
                $table->timestamp('join_window_opened_at')->nullable()->after('host_reminder_sent_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (Schema::hasColumn('rooms', 'join_window_opened_at')) {
                $table->dropColumn('join_window_opened_at');
            }
        });
    }
};
