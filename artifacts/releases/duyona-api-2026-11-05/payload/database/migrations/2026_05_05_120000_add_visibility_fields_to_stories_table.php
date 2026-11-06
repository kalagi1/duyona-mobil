<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stories', function (Blueprint $table) {
            $table->string('audience', 32)->default('public')->after('caption');
            $table->string('visibility', 32)->default('public')->after('audience');
            $table->string('privacy', 32)->default('public')->after('visibility');
            $table->boolean('close_friends_only')->default(false)->after('privacy');
        });
    }

    public function down(): void
    {
        Schema::table('stories', function (Blueprint $table) {
            $table->dropColumn([
                'audience',
                'visibility',
                'privacy',
                'close_friends_only',
            ]);
        });
    }
};
