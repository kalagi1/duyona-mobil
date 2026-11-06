<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_security_codes', function (Blueprint $table) {
            $table->foreignId('user_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('code_hash');
            $table->string('email');
            $table->string('purpose', 16);
            $table->string('target_hash', 64);
            $table->string('password_signature', 64);
            $table->string('session_id');
            $table->timestamp('expires_at');
            $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('sent_at');
            $table->timestamp('window_started_at');
            $table->unsignedInteger('send_count')->default(0);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_security_codes');
    }
};
