<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('netgsm_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('enabled')->default(false);
            $table->string('api_url')->default('https://api.netgsm.com.tr/sms/rest/v2/send');
            $table->string('user_code');
            $table->string('password');
            $table->string('msg_header');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('netgsm_settings');
    }
};
