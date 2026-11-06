<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('open_ai_settings', function (Blueprint $table) {
            $table->boolean('module_client_insight')->default(true)->after('system_prompt');
            $table->boolean('module_session_summary')->default(false)->after('module_client_insight');
            $table->boolean('module_homework_suggestion')->default(false)->after('module_session_summary');
            $table->boolean('module_risk_detection')->default(false)->after('module_homework_suggestion');
        });
    }

    public function down(): void
    {
        Schema::table('open_ai_settings', function (Blueprint $table) {
            $table->dropColumn([
                'module_client_insight',
                'module_session_summary',
                'module_homework_suggestion',
                'module_risk_detection',
            ]);
        });
    }
};
