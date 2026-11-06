<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('direct_messages', function (Blueprint $table) {
            if (!Schema::hasColumn('direct_messages', 'reply_to_id')) {
                $table->unsignedBigInteger('reply_to_id')->nullable()->after('message');
            }
            if (!Schema::hasColumn('direct_messages', 'deleted_at')) {
                $table->timestamp('deleted_at')->nullable()->after('attachment_size');
            }
        });
    }

    public function down(): void
    {
        Schema::table('direct_messages', function (Blueprint $table) {
            if (Schema::hasColumn('direct_messages', 'reply_to_id')) {
                $table->dropColumn('reply_to_id');
            }
            if (Schema::hasColumn('direct_messages', 'deleted_at')) {
                $table->dropColumn('deleted_at');
            }
        });
    }
};
