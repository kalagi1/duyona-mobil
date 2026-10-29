<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('client_task_completions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained('client_tasks')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->date('date');
            $table->boolean('completed')->default(true);
            $table->timestamps();

            $table->unique(['task_id', 'user_id', 'date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('client_task_completions');
    }
};
