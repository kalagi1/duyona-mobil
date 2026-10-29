<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_educations', function (Blueprint $table) {
            $table->string('diploma_path')->nullable()->after('is_continue');
        });
    }

    public function down(): void
    {
        Schema::table('user_educations', function (Blueprint $table) {
            $table->dropColumn('diploma_path');
        });
    }
};
