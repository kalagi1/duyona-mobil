<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_certificates', function (Blueprint $table) {
            if (!Schema::hasColumn('user_certificates', 'is_approved')) {
                $table->boolean('is_approved')->default(false)->after('year');
            }
            if (!Schema::hasColumn('user_certificates', 'approved_at')) {
                $table->timestamp('approved_at')->nullable()->after('is_approved');
            }
            if (!Schema::hasColumn('user_certificates', 'approved_by')) {
                $table->unsignedBigInteger('approved_by')->nullable()->after('approved_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('user_certificates', function (Blueprint $table) {
            if (Schema::hasColumn('user_certificates', 'approved_by')) {
                $table->dropColumn('approved_by');
            }
            if (Schema::hasColumn('user_certificates', 'approved_at')) {
                $table->dropColumn('approved_at');
            }
            if (Schema::hasColumn('user_certificates', 'is_approved')) {
                $table->dropColumn('is_approved');
            }
        });
    }
};
