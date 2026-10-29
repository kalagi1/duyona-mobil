<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paytr_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('enabled')->default(false);
            $table->string('merchant_id')->nullable();
            $table->string('merchant_key')->nullable();
            $table->string('merchant_salt')->nullable();
            $table->boolean('test_mode')->default(true);
            $table->boolean('debug_on')->default(true);
            $table->boolean('no_installment')->default(true);
            $table->unsignedTinyInteger('max_installment')->default(0);
            $table->string('currency', 10)->default('TL');
            $table->unsignedTinyInteger('timeout_limit')->default(30);
            $table->string('client_ip', 64)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('paytr_settings');
    }
};
