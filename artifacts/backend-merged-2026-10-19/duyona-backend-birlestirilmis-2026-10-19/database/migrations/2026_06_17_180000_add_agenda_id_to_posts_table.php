<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            if (!Schema::hasColumn('posts', 'agenda_id')) {
                $table->string('agenda_id', 80)->nullable()->after('location')->index();
            }
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            if (Schema::hasColumn('posts', 'agenda_id')) {
                $table->dropIndex(['agenda_id']);
                $table->dropColumn('agenda_id');
            }
        });
    }
};
