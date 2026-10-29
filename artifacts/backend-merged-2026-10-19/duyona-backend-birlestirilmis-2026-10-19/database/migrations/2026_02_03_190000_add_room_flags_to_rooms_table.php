<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->boolean('allow_mic')->default(true);
            $table->boolean('allow_questions')->default(true);
            $table->boolean('allow_donation')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn(['allow_mic', 'allow_questions', 'allow_donation']);
        });
    }
};
