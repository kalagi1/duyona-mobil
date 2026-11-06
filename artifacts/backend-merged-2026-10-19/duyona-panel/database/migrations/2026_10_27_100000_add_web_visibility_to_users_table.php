<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('users', 'show_on_web')) {
            Schema::table('users', function (Blueprint $table) {
                // Psikolog duyona.com'da (Uzmanlarımız / paylaşımlar) görünmeyi kabul etti mi? Varsayılan: hayır.
                $table->boolean('show_on_web')->default(false)->after('is_psychologist_approved');
            });
        }

        if (!Schema::hasColumn('users', 'web_consent_at')) {
            Schema::table('users', function (Blueprint $table) {
                $table->timestamp('web_consent_at')->nullable()->after('show_on_web');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('users', 'web_consent_at')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('web_consent_at');
            });
        }

        if (Schema::hasColumn('users', 'show_on_web')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('show_on_web');
            });
        }
    }
};
