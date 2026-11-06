<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('course_exam_submissions')) {
            return;
        }

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            if (!Schema::hasColumn('course_exam_submissions', 'exam_type')) {
                $table->string('exam_type')->default('room_training_final')->after('course_id');
            }

            if (!Schema::hasColumn('course_exam_submissions', 'certificate_id')) {
                $table->foreignId('certificate_id')->nullable()->constrained('certificates')->nullOnDelete()->after('rejection_reason');
            }

            if (!Schema::hasColumn('course_exam_submissions', 'sms_sent_at')) {
                $table->timestamp('sms_sent_at')->nullable()->after('certificate_id');
            }
        });

    }

    public function down(): void
    {
        if (!Schema::hasTable('course_exam_submissions')) {
            return;
        }

        Schema::table('course_exam_submissions', function (Blueprint $table) {
            if (Schema::hasColumn('course_exam_submissions', 'sms_sent_at')) {
                $table->dropColumn('sms_sent_at');
            }

            if (Schema::hasColumn('course_exam_submissions', 'certificate_id')) {
                $table->dropConstrainedForeignId('certificate_id');
            }

            if (Schema::hasColumn('course_exam_submissions', 'exam_type')) {
                $table->dropColumn('exam_type');
            }
        });
    }
};
