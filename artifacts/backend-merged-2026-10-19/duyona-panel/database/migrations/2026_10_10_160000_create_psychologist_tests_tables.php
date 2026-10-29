<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('psychologist_tests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('psychologist_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->text('description')->nullable();
            $table->enum('scoring', ['sum', 'none'])->default('sum');
            $table->json('result_bands')->nullable();
            $table->boolean('is_archived')->default(false);
            $table->timestamps();
        });

        Schema::create('psychologist_test_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_id')->constrained('psychologist_tests')->cascadeOnDelete();
            $table->unsignedSmallInteger('order')->default(0);
            $table->text('text');
            $table->enum('type', ['scale', 'single_choice', 'multi_choice', 'text'])->default('scale');
            $table->json('options')->nullable();
            $table->boolean('required')->default(true);
            $table->timestamps();
        });

        Schema::create('psychologist_test_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('test_id')->constrained('psychologist_tests')->cascadeOnDelete();
            $table->foreignId('psychologist_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('client_user_id')->constrained('users')->cascadeOnDelete();
            $table->text('message')->nullable();
            $table->date('due_date')->nullable();
            $table->enum('status', ['pending', 'completed'])->default('pending');
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('psychologist_test_responses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('assignment_id')->unique()->constrained('psychologist_test_assignments')->cascadeOnDelete();
            $table->json('answers');
            $table->integer('score')->nullable();
            $table->string('result_label')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('psychologist_test_responses');
        Schema::dropIfExists('psychologist_test_assignments');
        Schema::dropIfExists('psychologist_test_questions');
        Schema::dropIfExists('psychologist_tests');
    }
};
