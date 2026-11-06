<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Seans ücreti boş ya da 0 olan psikologlara varsayılan 1000 TL atanır.
     * Psikolog daha sonra Profilim'den kendi ücretini belirleyebilir.
     */
    public function up(): void
    {
        DB::table('users')
            ->where('role', 'psychologist')
            ->where(function ($query) {
                $query->whereNull('session_price')->orWhere('session_price', 0);
            })
            ->update(['session_price' => 1000]);
    }

    public function down(): void
    {
        // Geri alınamaz: eski değerler (boş/0) ayırt edilemez.
    }
};
