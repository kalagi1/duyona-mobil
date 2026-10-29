<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('game_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('game', 50);
            $table->unsignedInteger('best_score')->default(0);
            $table->unsignedInteger('last_score')->default(0);
            $table->json('payload')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'game']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('game_scores');
    }
};
