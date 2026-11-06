<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('username')->unique()->nullable()->after('name');
            $table->string('phone')->nullable()->after('email');
            $table->string('gender')->nullable()->after('phone');
            $table->date('birth_date')->nullable()->after('gender');
            $table->text('bio')->nullable()->after('birth_date');
            $table->string('profile_image')->nullable()->after('bio');
            $table->string('identity_image')->nullable()->after('profile_image');
            $table->string('criminal_record')->nullable()->after('identity_image');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'username',
                'phone',
                'gender',
                'birth_date',
                'bio',
                'profile_image',
                'identity_image',
                'criminal_record',
            ]);
        });
    }
};
