<?php

use App\Support\ServiceAreaCatalog;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Hizmet alanlarını Sezer hoca'nın kategorili listesine sıfırlar.
 *  - Listedeki tüm alanlar (kategori ile) var olur.
 *  - Eski alanlardan listede karşılığı olanların (Anksiyete → Kaygı (anksiyete) bozuklukları vb.)
 *    psikolog seçimleri yeni alana TAŞINIR.
 *  - Karşılığı olmayan eski alanlar silinir (psikolog bağlantıları cascade ile düşer).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!config('deployment.allow_service_area_reset')) {
            throw new \RuntimeException('Service area reset deletes existing selections. Back up the database and explicitly set DUYONA_ALLOW_SERVICE_AREA_RESET=true to proceed.');
        }

        if (!Schema::hasColumn('service_areas', 'category')) {
            return; // önce 150000 migration'ı çalışmalı
        }

        $hasActive = Schema::hasColumn('service_areas', 'is_active');

        // 1) Listedeki tüm alanları garanti et
        $katalogBasliklar = [];
        foreach (ServiceAreaCatalog::KATEGORILER as $kategori => $liste) {
            foreach ($liste as $baslik) {
                $katalogBasliklar[$baslik] = true;
                $var = DB::table('service_areas')->where('title', $baslik)->first();
                if ($var) {
                    DB::table('service_areas')->where('id', $var->id)->update(['category' => $kategori, 'updated_at' => now()]);
                    continue;
                }
                $row = ['title' => $baslik, 'category' => $kategori, 'created_at' => now(), 'updated_at' => now()];
                if ($hasActive) {
                    $row['is_active'] = true;
                }
                DB::table('service_areas')->insert($row);
            }
        }

        // 2) Eski ad → yeni ad (psikolog seçimlerini taşımak için)
        $eskiToYeni = [];
        foreach (ServiceAreaCatalog::ESLESMELER as $yeni => $eski) {
            $eskiToYeni[ServiceAreaCatalog::norm($eski)] = $yeni;
        }

        $eskiler = DB::table('service_areas')->whereNotIn('title', array_keys($katalogBasliklar))->get();
        foreach ($eskiler as $eski) {
            $yeniBaslik = $eskiToYeni[ServiceAreaCatalog::norm($eski->title)] ?? null;
            $yeni = $yeniBaslik ? DB::table('service_areas')->where('title', $yeniBaslik)->first() : null;

            if ($yeni) {
                $baglar = DB::table('psychologist_service_area')->where('service_area_id', $eski->id)->get();
                foreach ($baglar as $b) {
                    DB::table('psychologist_service_area')->insertOrIgnore([
                        'user_id' => $b->user_id,
                        'service_area_id' => $yeni->id,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            DB::table('psychologist_service_area')->where('service_area_id', $eski->id)->delete();
            DB::table('service_areas')->where('id', $eski->id)->delete();
        }
    }

    public function down(): void
    {
        // Silinen eski alanlar geri getirilmez
    }
};
