<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_mood_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('mood_key', 40);
            $table->unsignedTinyInteger('mood_value');
            $table->text('note')->nullable();
            $table->date('recorded_on');
            $table->timestamps();

            $table->unique(['user_id', 'recorded_on']);
            $table->index(['user_id', 'recorded_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_mood_entries');
    }
};
