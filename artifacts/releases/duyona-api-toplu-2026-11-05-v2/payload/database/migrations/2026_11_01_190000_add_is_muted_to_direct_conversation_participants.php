<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        if (!Schema::hasColumn('direct_conversation_participants', 'is_muted')) {
            Schema::table('direct_conversation_participants', fn (Blueprint $t) => $t->boolean('is_muted')->default(false));
        }
    }
    public function down(): void {
        Schema::table('direct_conversation_participants', fn (Blueprint $t) => $t->dropColumn('is_muted'));
    }
};
