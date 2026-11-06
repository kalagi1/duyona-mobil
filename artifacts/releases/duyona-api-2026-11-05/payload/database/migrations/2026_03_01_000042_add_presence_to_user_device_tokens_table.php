<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_device_tokens', function (Blueprint $table) {
            $table->string('app_state', 20)->nullable()->after('device_id');
            $table->timestamp('last_active_at')->nullable()->after('app_state');
            $table->index(['user_id', 'app_state', 'last_active_at'], 'user_device_presence_idx');
        });
    }

    public function down(): void
    {
        Schema::table('user_device_tokens', function (Blueprint $table) {
            $table->dropIndex('user_device_presence_idx');
            $table->dropColumn(['app_state', 'last_active_at']);
        });
    }
};
