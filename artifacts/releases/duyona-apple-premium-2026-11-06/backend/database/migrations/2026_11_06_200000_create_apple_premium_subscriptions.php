<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::create('apple_premium_subscriptions', function (Blueprint $table) {
            $table->id(); $table->string('original_transaction_id',32)->unique();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('environment',16); $table->string('product_id');
            $table->boolean('active')->default(false); $table->timestamp('expires_at')->nullable();
            $table->timestamp('verified_at')->nullable(); $table->timestamps();
            $table->index(['user_id','active']); $table->index('verified_at');
        });
    }
    public function down(): void { Schema::dropIfExists('apple_premium_subscriptions'); }
};
