<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('direct_conversation_participants', function (Blueprint $table) {
            $table->timestamp('hidden_at')->nullable()->after('last_read_at');
        });
    }

    public function down(): void
    {
        Schema::table('direct_conversation_participants', function (Blueprint $table) {
            $table->dropColumn('hidden_at');
        });
    }
};
