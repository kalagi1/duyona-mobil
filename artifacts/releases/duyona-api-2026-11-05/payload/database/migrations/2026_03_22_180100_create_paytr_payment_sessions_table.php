<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paytr_payment_sessions', function (Blueprint $table) {
            $table->id();
            $table->uuid('session_uuid')->unique();
            $table->string('merchant_oid', 64)->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('psychologist_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('appointment_id')->nullable()->constrained('appointments')->nullOnDelete();
            $table->date('date');
            $table->unsignedTinyInteger('hour');
            $table->string('service_area_title')->nullable();
            $table->text('note')->nullable();
            $table->decimal('amount', 10, 2);
            $table->decimal('amount_paid', 10, 2)->nullable();
            $table->string('currency', 10)->default('TL');
            $table->string('status', 20)->default('pending');
            $table->string('paytr_status', 20)->nullable();
            $table->string('payment_type', 20)->nullable();
            $table->string('failed_reason_code', 20)->nullable();
            $table->string('failed_reason_message')->nullable();
            $table->string('user_ip', 64)->nullable();
            $table->text('checkout_url')->nullable();
            $table->json('request_payload')->nullable();
            $table->json('callback_payload')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['psychologist_id', 'date', 'hour', 'status'], 'paytr_session_slot_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paytr_payment_sessions');
    }
};
