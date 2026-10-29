<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('livekit_settings', function (Blueprint $table) {
            $table->id();
            $table->string('api_key');
            $table->string('api_secret');
            $table->string('ws_url');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('livekit_settings');
    }
};
