<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('refund_requests', function (Blueprint $table) {
            $table->string('paytr_refund_reference_no')->nullable()->after('processed_at');
            $table->json('paytr_refund_payload')->nullable()->after('paytr_refund_reference_no');
            $table->text('paytr_refund_error')->nullable()->after('paytr_refund_payload');
            $table->timestamp('paytr_refunded_at')->nullable()->after('paytr_refund_error');
        });
    }

    public function down(): void
    {
        Schema::table('refund_requests', function (Blueprint $table) {
            $table->dropColumn([
                'paytr_refund_reference_no',
                'paytr_refund_payload',
                'paytr_refund_error',
                'paytr_refunded_at',
            ]);
        });
    }
};
