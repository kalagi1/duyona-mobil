<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('withdrawal_requests', function (Blueprint $table) {
            $table->decimal('gross_amount', 10, 2)->nullable()->after('amount');
            $table->decimal('deduction_amount', 10, 2)->nullable()->after('gross_amount');
            $table->decimal('deduction_rate', 5, 4)->nullable()->after('deduction_amount');
        });
    }

    public function down(): void
    {
        Schema::table('withdrawal_requests', function (Blueprint $table) {
            $table->dropColumn(['gross_amount', 'deduction_amount', 'deduction_rate']);
        });
    }
};
