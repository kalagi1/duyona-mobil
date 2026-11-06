<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_reports', function (Blueprint $table) {
            if (!Schema::hasColumn('user_reports', 'source')) {
                $table->string('source', 100)->nullable()->after('reason');
            }
            if (!Schema::hasColumn('user_reports', 'context_room_id')) {
                $table->string('context_room_id', 120)->nullable()->after('source');
            }
            if (!Schema::hasColumn('user_reports', 'context_match_id')) {
                $table->string('context_match_id', 120)->nullable()->after('context_room_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('user_reports', function (Blueprint $table) {
            $drops = [];
            if (Schema::hasColumn('user_reports', 'context_match_id')) {
                $drops[] = 'context_match_id';
            }
            if (Schema::hasColumn('user_reports', 'context_room_id')) {
                $drops[] = 'context_room_id';
            }
            if (Schema::hasColumn('user_reports', 'source')) {
                $drops[] = 'source';
            }
            if (!empty($drops)) {
                $table->dropColumn($drops);
            }
        });
    }
};
