<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('netgsm_settings', function (Blueprint $table) {
            $table->string('app_name')->nullable()->after('msg_header');
        });
    }

    public function down(): void
    {
        Schema::table('netgsm_settings', function (Blueprint $table) {
            $table->dropColumn('app_name');
        });
    }
};
