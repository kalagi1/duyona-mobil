<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_reports', function (Blueprint $table) {
            $table->string('status', 20)->default('open')->after('reason');
            $table->timestamp('resolved_at')->nullable()->after('status');
            $table->foreignId('resolved_by')->nullable()->after('resolved_at')->constrained('users')->nullOnDelete();
            $table->text('resolution_note')->nullable()->after('resolved_by');
            $table->index(['status', 'created_at']);
        });

        Schema::table('post_reports', function (Blueprint $table) {
            $table->string('status', 20)->default('open')->after('reason');
            $table->timestamp('resolved_at')->nullable()->after('status');
            $table->foreignId('resolved_by')->nullable()->after('resolved_at')->constrained('users')->nullOnDelete();
            $table->text('resolution_note')->nullable()->after('resolved_by');
            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::table('user_reports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('resolved_by');
            $table->dropIndex(['status', 'created_at']);
            $table->dropColumn(['status', 'resolved_at', 'resolution_note']);
        });

        Schema::table('post_reports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('resolved_by');
            $table->dropIndex(['status', 'created_at']);
            $table->dropColumn(['status', 'resolved_at', 'resolution_note']);
        });
    }
};
