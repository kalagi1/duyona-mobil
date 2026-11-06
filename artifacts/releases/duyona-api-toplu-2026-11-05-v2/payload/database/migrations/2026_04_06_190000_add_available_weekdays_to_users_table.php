<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->json('available_weekdays')->nullable()->after('work_end');
        });

        DB::table('users')
            ->whereNull('available_weekdays')
            ->update([
                'available_weekdays' => json_encode([1, 2, 3, 4, 5, 6, 7]),
            ]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('available_weekdays');
        });
    }
};
