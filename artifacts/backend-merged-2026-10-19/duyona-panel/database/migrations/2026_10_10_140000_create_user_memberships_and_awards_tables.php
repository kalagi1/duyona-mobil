<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Psikoloğun meslek örgütü / dernek üyelikleri (onay gerektirmez, psikolog kendisi girer)
        Schema::create('user_memberships', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('organization', 255);
            $table->string('role', 255)->nullable();          // Asil Üye, Şehir Temsilcisi…
            $table->date('start_date')->nullable();           // ay/yıl (ayın 1'i olarak saklanır)
            $table->date('end_date')->nullable();
            $table->boolean('is_current')->default(false);    // "Devam ediyor"
            $table->timestamps();

            $table->index(['user_id', 'start_date']);
        });

        // Onurlar ve ödüller
        Schema::create('user_awards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 255);
            $table->string('issuer', 255)->nullable();        // Veren kurum
            $table->date('awarded_at')->nullable();           // ay/yıl
            $table->text('description')->nullable();          // GPA, ilişkili okul vb. serbest metin
            $table->timestamps();

            $table->index(['user_id', 'awarded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_awards');
        Schema::dropIfExists('user_memberships');
    }
};
