<?php

use App\Support\ServiceAreaCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('service_areas', 'category')) {
            Schema::table('service_areas', function (Blueprint $table) {
                $table->string('category', 100)->nullable()->after('title');
            });
        }

        $mevcut = DB::table('service_areas')->pluck('title')->all();
        [$guncelle, $ekle] = ServiceAreaCatalog::plan($mevcut);

        // Mevcut alanlar: adı DEĞİŞMEZ, yalnızca (boşsa) kategori atanır
        foreach ($guncelle as $baslik => $kategori) {
            DB::table('service_areas')
                ->where('title', $baslik)
                ->whereNull('category')
                ->update(['category' => $kategori, 'updated_at' => now()]);
        }

        // Listedeki yeni alanlar
        $hasActive = Schema::hasColumn('service_areas', 'is_active');
        foreach ($ekle as $baslik => $kategori) {
            try {
                $row = [
                    'title' => $baslik,
                    'category' => $kategori,
                    'created_at' => now(),
                    'updated_at' => now(),
                ];
                if ($hasActive) {
                    $row['is_active'] = true;
                }
                DB::table('service_areas')->insert($row);
            } catch (\Throwable $e) {
                // Aynı ad zaten varsa (unique) atla
            }
        }
    }

    public function down(): void
    {
        // Eklenen alanlar geri alınmaz (psikologlara bağlanmış olabilir); yalnızca kategori sütunu kaldırılır
        if (Schema::hasColumn('service_areas', 'category')) {
            Schema::table('service_areas', function (Blueprint $table) {
                $table->dropColumn('category');
            });
        }
    }
};
