<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->string('status')->default('scheduled')->after('note');
            $table->timestamp('cancelled_at')->nullable()->after('status');
            $table->foreignId('cancelled_by_user_id')->nullable()->after('cancelled_at')->constrained('users')->nullOnDelete();
            $table->text('cancellation_reason')->nullable()->after('cancelled_by_user_id');
            $table->decimal('refund_amount', 10, 2)->nullable()->after('cancellation_reason');
            $table->string('refund_status')->default('none')->after('refund_amount');
            $table->timestamp('rescheduled_at')->nullable()->after('refund_status');
            $table->date('rescheduled_from_date')->nullable()->after('rescheduled_at');
            $table->string('rescheduled_from_time')->nullable()->after('rescheduled_from_date');
        });
    }

    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cancelled_by_user_id');
            $table->dropColumn([
                'status',
                'cancelled_at',
                'cancellation_reason',
                'refund_amount',
                'refund_status',
                'rescheduled_at',
                'rescheduled_from_date',
                'rescheduled_from_time',
            ]);
        });
    }
};
