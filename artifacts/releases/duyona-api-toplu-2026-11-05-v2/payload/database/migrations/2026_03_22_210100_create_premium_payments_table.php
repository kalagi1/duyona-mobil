<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('premium_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('plan_code');
            $table->string('plan_name');
            $table->string('merchant_oid')->unique();
            $table->uuid('checkout_token')->unique();
            $table->string('status')->default('pending');
            $table->unsignedInteger('amount');
            $table->string('currency', 10)->default('TL');
            $table->text('iframe_token')->nullable();
            $table->string('paytr_payment_type')->nullable();
            $table->text('paytr_error')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('premium_payments');
    }
};
