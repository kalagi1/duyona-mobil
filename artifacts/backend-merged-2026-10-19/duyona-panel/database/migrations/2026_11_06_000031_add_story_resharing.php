<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('stories', function (Blueprint $table) {
            $table->boolean('resharing_allowed')->default(false);
            $table->json('reshare_source')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('stories', fn (Blueprint $table) => $table->dropColumn(['resharing_allowed', 'reshare_source']));
    }
};
