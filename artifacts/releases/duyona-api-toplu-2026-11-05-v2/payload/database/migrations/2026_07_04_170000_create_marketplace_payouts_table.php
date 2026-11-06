<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketplace_payouts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('appointment_id')->nullable()->constrained('appointments')->nullOnDelete();
            $table->foreignId('paytr_payment_session_id')->nullable()->constrained('paytr_payment_sessions')->nullOnDelete();
            $table->foreignId('psychologist_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('client_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('merchant_oid', 64);
            $table->string('trans_id', 60)->unique();
            $table->decimal('gross_amount', 10, 2);
            $table->decimal('commission_rate', 5, 2)->default(20);
            $table->decimal('commission_amount', 10, 2)->default(0);
            $table->decimal('stopaj_rate', 5, 2)->default(0);
            $table->decimal('stopaj_amount', 10, 2)->default(0);
            $table->decimal('net_amount', 10, 2);
            $table->string('currency', 8)->default('TL');
            $table->string('transfer_name', 255);
            $table->string('transfer_iban', 50);
            $table->timestamp('eligible_at')->nullable();
            $table->string('status', 32)->default('queued');
            $table->unsignedInteger('attempts')->default(0);
            $table->string('paytr_reference', 100)->nullable();
            $table->json('paytr_response')->nullable();
            $table->text('failure_reason')->nullable();
            $table->timestamp('transferred_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'eligible_at']);
            $table->index(['psychologist_id', 'status']);
            $table->index(['merchant_oid']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('marketplace_payouts');
    }
};
