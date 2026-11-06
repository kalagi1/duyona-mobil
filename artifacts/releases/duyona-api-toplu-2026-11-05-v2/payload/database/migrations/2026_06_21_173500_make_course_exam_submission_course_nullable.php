<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('course_exam_submissions') || !Schema::hasColumn('course_exam_submissions', 'course_id')) {
            return;
        }

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->dropForeign(['course_id']);
        });

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->foreignId('course_id')->nullable()->change();
        });

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->foreign('course_id')->references('id')->on('courses')->nullOnDelete();
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('course_exam_submissions') || !Schema::hasColumn('course_exam_submissions', 'course_id')) {
            return;
        }

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->dropForeign(['course_id']);
        });

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->foreignId('course_id')->nullable(false)->change();
        });

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            $table->foreign('course_id')->references('id')->on('courses')->cascadeOnDelete();
        });
    }
};
