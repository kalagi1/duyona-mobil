<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('shadow_match_usages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('matched_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->uuid('match_id');
            $table->string('room_id');
            $table->timestamp('matched_at');
            $table->timestamps();

            $table->unique(['user_id', 'match_id']);
            $table->index(['user_id', 'matched_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shadow_match_usages');
    }
};
