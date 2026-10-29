<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sudoku_levels', function (Blueprint $table) {
            $table->id();
            $table->string('difficulty', 20);
            $table->unsignedInteger('level_number');
            $table->json('puzzle');
            $table->json('solution');
            $table->timestamps();

            $table->unique(['difficulty', 'level_number']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sudoku_levels');
    }
};
