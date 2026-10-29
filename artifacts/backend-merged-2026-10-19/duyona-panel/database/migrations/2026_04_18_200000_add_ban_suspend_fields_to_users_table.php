<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('is_banned')->default(false)->after('is_premium');
            $table->string('ban_reason')->nullable()->after('is_banned');
            $table->timestamp('banned_at')->nullable()->after('ban_reason');
            $table->unsignedBigInteger('banned_by')->nullable()->after('banned_at');
            $table->boolean('is_suspended')->default(false)->after('banned_by');
            $table->string('suspend_reason')->nullable()->after('is_suspended');
            $table->timestamp('suspended_at')->nullable()->after('suspend_reason');
            $table->timestamp('suspended_until')->nullable()->after('suspended_at');
            $table->unsignedBigInteger('suspended_by')->nullable()->after('suspended_until');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'is_banned', 'ban_reason', 'banned_at', 'banned_by',
                'is_suspended', 'suspend_reason', 'suspended_at', 'suspended_until', 'suspended_by',
            ]);
        });
    }
};
