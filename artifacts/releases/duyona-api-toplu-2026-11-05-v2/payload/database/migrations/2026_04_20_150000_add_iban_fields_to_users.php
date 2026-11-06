<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('iban', 50)->nullable()->after('phone');
            $table->string('iban_name', 255)->nullable()->after('iban');
            $table->string('iban_bank', 100)->nullable()->after('iban_name');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['iban', 'iban_name', 'iban_bank']);
        });
    }
};
