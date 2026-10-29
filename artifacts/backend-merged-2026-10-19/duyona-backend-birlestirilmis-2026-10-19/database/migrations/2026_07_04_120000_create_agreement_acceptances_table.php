<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agreement_acceptances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('agreement_key', 120);
            $table->string('agreement_title');
            $table->string('agreement_version', 40);
            $table->string('context_type', 80)->nullable();
            $table->string('context_id', 120)->nullable();
            $table->timestamp('accepted_at');
            $table->json('payload')->nullable();
            $table->longText('rendered_content')->nullable();
            $table->string('ip_address', 64)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            $table->index(['agreement_key', 'agreement_version']);
            $table->index(['context_type', 'context_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agreement_acceptances');
    }
};
