<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $roomTrainingQuestionIds = DB::table('course_questions')
            ->join('courses', 'courses.id', '=', 'course_questions.course_id')
            ->where('courses.is_room_training', true)
            ->pluck('course_questions.id');

        Schema::table('course_questions', function (Blueprint $table) {
            $table->dropForeign(['course_id']);
        });

        Schema::table('course_questions', function (Blueprint $table) {
            $table->foreignId('course_id')->nullable()->change();
        });

        Schema::table('course_questions', function (Blueprint $table) {
            $table->foreign('course_id')->references('id')->on('courses')->nullOnDelete();
        });

        if ($roomTrainingQuestionIds->isNotEmpty()) {
            DB::table('course_questions')
                ->whereIn('id', $roomTrainingQuestionIds)
                ->update(['course_id' => null]);
        }
    }

    public function down(): void
    {
        Schema::table('course_questions', function (Blueprint $table) {
            $table->dropForeign(['course_id']);
        });

        Schema::table('course_questions', function (Blueprint $table) {
            $table->foreignId('course_id')->nullable(false)->change();
        });

        Schema::table('course_questions', function (Blueprint $table) {
            $table->foreign('course_id')->references('id')->on('courses')->cascadeOnDelete();
        });
    }
};
