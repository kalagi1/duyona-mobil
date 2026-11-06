<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->timestamp('completed_by_psychologist_at')->nullable()->after('appointment_time');
            $table->timestamp('completed_by_client_at')->nullable()->after('completed_by_psychologist_at');
            $table->unsignedTinyInteger('rating')->nullable()->after('completed_by_client_at');
            $table->json('rating_tags')->nullable()->after('rating');
            $table->text('rating_note')->nullable()->after('rating_tags');
            $table->boolean('rating_anonymous')->default(false)->after('rating_note');
        });
    }

    public function down(): void
    {
        Schema::table('appointments', function (Blueprint $table) {
            $table->dropColumn([
                'completed_by_psychologist_at',
                'completed_by_client_at',
                'rating',
                'rating_tags',
                'rating_note',
                'rating_anonymous',
            ]);
        });
    }
};
