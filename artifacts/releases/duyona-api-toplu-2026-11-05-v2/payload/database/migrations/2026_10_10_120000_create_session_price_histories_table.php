<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('session_price_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('old_price')->nullable();
            $table->unsignedInteger('new_price')->nullable();
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            // 'update' = fiyat değişti, 'baseline' = takip başladığında mevcut fiyatın ilk kaydı
            $table->string('source', 20)->default('update');
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });

        // Takip başlangıcı: fiyatı girilmiş psikologların mevcut fiyatını ilk kayıt olarak yaz
        $now = now();
        $rows = DB::table('users')
            ->where('role', 'psychologist')
            ->whereNotNull('session_price')
            ->get(['id', 'session_price'])
            ->map(fn ($u) => [
                'user_id' => $u->id,
                'old_price' => null,
                'new_price' => $u->session_price,
                'changed_by' => null,
                'source' => 'baseline',
                'created_at' => $now,
                'updated_at' => $now,
            ])
            ->all();

        if ($rows) {
            DB::table('session_price_histories')->insert($rows);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('session_price_histories');
    }
};
