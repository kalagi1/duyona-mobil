<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            if (!Schema::hasColumn('appointments', 'completion_requested_at')) {
                $table->timestamp('completion_requested_at')->nullable()->after('completed_by_psychologist_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            if (Schema::hasColumn('appointments', 'completion_requested_at')) {
                $table->dropColumn('completion_requested_at');
            }
        });
    }
};
