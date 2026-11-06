<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (!Schema::hasColumn('direct_conversations', 'description')) {
            Schema::table('direct_conversations', fn (Blueprint $table) => $table->text('description')->nullable());
        }
    }
    public function down(): void {
        Schema::table('direct_conversations', fn (Blueprint $table) => $table->dropColumn('description'));
    }
};
