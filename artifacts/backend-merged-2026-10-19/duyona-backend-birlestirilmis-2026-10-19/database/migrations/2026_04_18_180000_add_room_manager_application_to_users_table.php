<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Kayıt sırasında "masa yöneticisi" rolünü seçip belge yükleyen kullanıcıları işaretler.
            // is_room_manager_candidate=true ise onaylanmış, applied && !approved ise beklemede.
            $table->boolean('applied_room_manager')->default(false)->after('is_room_manager_candidate');
            $table->string('room_manager_document_path')->nullable()->after('applied_room_manager');
            $table->timestamp('room_manager_rejected_at')->nullable()->after('room_manager_document_path');
            $table->text('room_manager_rejection_reason')->nullable()->after('room_manager_rejected_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'applied_room_manager',
                'room_manager_document_path',
                'room_manager_rejected_at',
                'room_manager_rejection_reason',
            ]);
        });
    }
};
