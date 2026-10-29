<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('premium_payments', function (Blueprint $table) {
            $table->string('provider', 50)->nullable()->after('status');
            $table->string('store_product_id')->nullable()->after('currency');
            $table->string('store_package_name')->nullable()->after('store_product_id');
            $table->string('store_purchase_token', 2048)->nullable()->after('store_package_name');
            $table->string('provider_order_id')->nullable()->after('store_purchase_token');
            $table->timestamp('verified_at')->nullable()->after('paid_at');
        });
    }

    public function down(): void
    {
        Schema::table('premium_payments', function (Blueprint $table) {
            $table->dropColumn([
                'provider',
                'store_product_id',
                'store_package_name',
                'store_purchase_token',
                'provider_order_id',
                'verified_at',
            ]);
        });
    }
};
