<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (!Schema::hasColumn('rooms', 'max_participants')) {
                $table->unsignedInteger('max_participants')->nullable()->after('tags');
            }
            if (!Schema::hasColumn('rooms', 'room_cover')) {
                $table->string('room_cover')->nullable()->after('max_participants');
            }
            if (!Schema::hasColumn('rooms', 'allow_anonymous')) {
                $table->boolean('allow_anonymous')->default(false)->after('allow_donation');
            }
            if (!Schema::hasColumn('rooms', 'room_mode')) {
                $table->string('room_mode', 20)->default('now')->after('allow_anonymous');
            }
            if (!Schema::hasColumn('rooms', 'scheduled_at')) {
                $table->timestamp('scheduled_at')->nullable()->after('room_mode');
            }
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (Schema::hasColumn('rooms', 'scheduled_at')) {
                $table->dropColumn('scheduled_at');
            }
            if (Schema::hasColumn('rooms', 'room_mode')) {
                $table->dropColumn('room_mode');
            }
            if (Schema::hasColumn('rooms', 'allow_anonymous')) {
                $table->dropColumn('allow_anonymous');
            }
            if (Schema::hasColumn('rooms', 'room_cover')) {
                $table->dropColumn('room_cover');
            }
            if (Schema::hasColumn('rooms', 'max_participants')) {
                $table->dropColumn('max_participants');
            }
        });
    }
};
