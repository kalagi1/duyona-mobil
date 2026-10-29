<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('users', 'psychologist_approved_at')) {
            Schema::table('users', function (Blueprint $table) {
                // Kademeli komisyon (ilk ay / ikinci ay / sonrası) bu tarihten itibaren sayılır
                $table->timestamp('psychologist_approved_at')->nullable()->after('is_psychologist_approved');
            });
        }

        // Mevcut onaylı psikologlar için onay tarihi bilinmiyor → kayıt tarihi esas alınır
        DB::table('users')
            ->where('role', 'psychologist')
            ->where('is_psychologist_approved', true)
            ->whereNull('psychologist_approved_at')
            ->update(['psychologist_approved_at' => DB::raw('created_at')]);
    }

    public function down(): void
    {
        if (Schema::hasColumn('users', 'psychologist_approved_at')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('psychologist_approved_at');
            });
        }
    }
};
