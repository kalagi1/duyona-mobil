<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('course_exam_submission_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('submission_id')->constrained('course_exam_submissions')->cascadeOnDelete();
            $table->foreignId('course_question_id')->constrained('course_questions')->cascadeOnDelete();
            $table->longText('answer_text');
            $table->timestamps();

            $table->unique(['submission_id', 'course_question_id'], 'course_exam_submission_answers_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_exam_submission_answers');
    }
};
