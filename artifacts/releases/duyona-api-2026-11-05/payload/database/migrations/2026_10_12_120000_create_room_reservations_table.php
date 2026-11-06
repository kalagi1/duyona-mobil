<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (!Schema::hasTable('room_reservations')) {
            Schema::create('room_reservations', function (Blueprint $table) {
                $table->id();
                $table->foreignId('room_id')->constrained('rooms')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->string('status', 20)->default('reserved'); // reserved | cancelled | attended
                $table->boolean('is_anonymous')->default(false);
                $table->timestamp('reserved_at')->nullable();
                $table->timestamp('cancelled_at')->nullable();
                $table->timestamp('reminder_sent_at')->nullable();
                $table->timestamps();
                $table->unique(['room_id', 'user_id']);
                $table->index(['room_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('room_reservations');
    }
};
