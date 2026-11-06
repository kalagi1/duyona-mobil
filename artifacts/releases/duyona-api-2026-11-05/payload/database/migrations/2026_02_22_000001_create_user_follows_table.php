<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_private_account')->default(false)->after('role');
        });

        Schema::create('user_follows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('follower_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('followed_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 20)->default('pending'); // pending|accepted|rejected
            $table->timestamps();

            $table->unique(['follower_id', 'followed_id']);
            $table->index(['followed_id', 'status']);
            $table->index(['follower_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_follows');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('is_private_account');
        });
    }
};

