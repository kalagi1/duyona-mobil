<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            if (!Schema::hasColumn('posts', 'hide_likes')) {
                $table->boolean('hide_likes')->default(false)->after('comments_closed');
            }
            if (!Schema::hasColumn('posts', 'is_archived')) {
                $table->boolean('is_archived')->default(false)->after('hide_likes');
            }
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            if (Schema::hasColumn('posts', 'is_archived')) {
                $table->dropColumn('is_archived');
            }
            if (Schema::hasColumn('posts', 'hide_likes')) {
                $table->dropColumn('hide_likes');
            }
        });
    }
};
