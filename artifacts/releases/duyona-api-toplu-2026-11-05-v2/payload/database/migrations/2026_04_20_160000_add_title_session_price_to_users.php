<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('title', 120)->nullable()->after('bio');
            $table->unsignedInteger('session_price')->nullable()->after('title');
            $table->unsignedSmallInteger('experience_years')->nullable()->after('session_price');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['title', 'session_price', 'experience_years']);
        });
    }
};
