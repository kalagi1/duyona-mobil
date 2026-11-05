<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('stories', function (Blueprint $table) {
            $table->foreignId('chain_root_id')->nullable()->constrained('stories')->nullOnDelete();
            $table->unique(['chain_root_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::table('stories', function (Blueprint $table) {
            $table->dropUnique(['chain_root_id', 'user_id']);
            $table->dropConstrainedForeignId('chain_root_id');
        });
    }
};
