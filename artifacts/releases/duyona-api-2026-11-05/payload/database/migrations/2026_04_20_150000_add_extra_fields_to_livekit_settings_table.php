<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('livekit_settings', function (Blueprint $table) {
            $table->unsignedInteger('max_participants')->default(50)->after('ws_url');
            $table->unsignedInteger('idle_timeout')->default(300)->after('max_participants');
            $table->string('video_quality', 10)->default('720p')->after('idle_timeout');
            $table->unsignedInteger('token_ttl')->default(3600)->after('video_quality');
            $table->boolean('auto_record')->default(false)->after('token_ttl');
            $table->boolean('noise_cancellation')->default(true)->after('auto_record');
            $table->boolean('background_blur')->default(true)->after('noise_cancellation');
            $table->boolean('screen_share')->default(true)->after('background_blur');
            $table->boolean('ip_restriction')->default(false)->after('screen_share');
        });
    }

    public function down(): void
    {
        Schema::table('livekit_settings', function (Blueprint $table) {
            $table->dropColumn([
                'max_participants', 'idle_timeout', 'video_quality', 'token_ttl',
                'auto_record', 'noise_cancellation', 'background_blur', 'screen_share', 'ip_restriction',
            ]);
        });
    }
};
