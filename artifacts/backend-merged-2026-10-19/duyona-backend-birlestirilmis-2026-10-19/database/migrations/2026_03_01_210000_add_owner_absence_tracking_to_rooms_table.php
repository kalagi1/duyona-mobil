<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (!Schema::hasColumn('rooms', 'owner_left_at')) {
                $table->timestamp('owner_left_at')->nullable()->after('is_ended');
            }
            if (!Schema::hasColumn('rooms', 'ended_reason')) {
                $table->string('ended_reason', 64)->nullable()->after('owner_left_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            if (Schema::hasColumn('rooms', 'ended_reason')) {
                $table->dropColumn('ended_reason');
            }
            if (Schema::hasColumn('rooms', 'owner_left_at')) {
                $table->dropColumn('owner_left_at');
            }
        });
    }
};
