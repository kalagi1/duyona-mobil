# Duyona — tüm yerel API değişiklikleri, 5 Kasım 2026 v2

Bu paket diğer Duyona sohbetlerinin ortak `artifacts/backend-merged-2026-10-19/duyona-panel` klasörüne işlediği mevcut API kaynaklarının dondurulmuş kopyasıdır. 513 kaynak dosyası ve yalnız izin listesindeki 27 migration içerir. Ayrı projelere veya bu klasöre henüz aktarılmamış değişiklikler kapsam dışıdır.

Kapsam: mevcut hesap güvenliği, gönderi/etiket/repost, profil/gizlilik, DM ve diğer API güncellemeleri; Story paylaşımı ve yetkili medya; ffprobe olmadan getID3 MP4 doğrulaması; sabit 24 saatlik süre şeması; etkileşimli metadata ve metin içi mention; anket/soru/emoji slider/geri sayım yanıt API'si ve yetkileri. Mobil kaynaklar, native filtre/ses altyapısı ve yerel taslaklar sunucuya yüklenmez. Taslak düğmesi düzeltmesi mobil uygulama değişikliğidir.

## Yükleme ve komutlar

ZIP'i Plesk'te **Ana dizine**, yani api.duyona.com ile aynı seviyeye yükle. API/public/httpdocs içine açma. Site kullanıcısıyla çalıştır; sudo gerekmez:

```bash
cd ~ &&
unzip -n duyona-api-toplu-2026-11-05-v2.zip &&
bash "$HOME/duyona-api-toplu-2026-11-05-v2/install.sh" check "$HOME/api.duyona.com" &&
bash "$HOME/duyona-api-toplu-2026-11-05-v2/install.sh" apply "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

İlk kontrol başarılı olmadan apply çalışmaz. PHP otomatik olarak Plesk PHP 8.3/8.2/8.4 yollarından seçilir. Farklı sürüm gerekiyorsa her iki bash komutunun başına `PHP_BIN=/opt/plesk/php/8.3/bin/php` eklenebilir. Önceki paketlerde olduğu gibi Composer ve MySQL yedek aracı sunucuda bulunmalı.

Son başarı satırı: **DUYONA TOPLU API V2 KURULUM TAMAM. Yedek: ...**

Sonra Plesk üzerinden **api.duyona.com PHP-FPM/OPcache** işlemini yenile; telefonda Duyona'yı Reload yap. Yalnız terminal PHP'sinin cache temizliği web PHP'sini yenilemiş sayılmaz.

## Kurulumun yaptıkları

1. Paket SHA-256, PHP/eklentiler, mevcut Laravel/MySQL şeması ve migration geçmişini kontrol eder. Canlı dosyaları önceki paketlerdeki veya yereldeki bilinen sürümlerle karşılaştırır; farklı dosyada STOP verir. Böylece sunucudaki bağımsız özel değişiklikler sessizce ezilmez.
2. Kurulum kilidi alır ve kontrolleri tekrarlar; bakım modunda API dışındaki 0700 özel dizine veritabanı yedeği ve mevcut uygulama/.env/vendor/medya arşivi alır. Yedek alınamazsa kaynak uygulanmaz.
3. Yalnız manifestteki kaynakları atomik dosya değişimiyle uygular. `.env`, APP_KEY, kullanıcı medyası ve veritabanı dosyalarını paketten kopyalamaz. Composer.lock sürümleriyle `install --no-dev --no-scripts` çalıştırır; composer update yapılmaz.
4. `migrations.txt` dosyasındaki migration'ları tek tek `migrate --force --path=...` ile uygular. Zaten uygulanmış kayıtlar atlanır. Genel `artisan migrate --force` çalıştırılmaz; başka bekleyen migration'lar yürütülmez.
5. Kaynak/rota/şema ve Story süre sütunlarını doğrular, queue restart sinyali gönderir, uygulamayı açar.

Son eski API paketine eklenen üç hedef migration:

- `2026_11_05_200000_fix_story_expiry_auto_update.php`: eski MySQL TIMESTAMP otomatik güncellemesini kaldırır; Story kullanıcı kayıtlarını topluca güncellemez.
- `2026_11_05_210000_add_story_interactions.php`: Story etkileşim JSON alanı.
- `2026_11_05_230000_create_story_widget_responses.php`: kullanıcı oy/yanıt tablosu ve tekrar yanıtı önleyen benzersiz anahtar.

Eski paketin kalan 24 migration'ı da listede olduğundan, sunucu daha önce güncellendiyse bunlar tekrar uygulanmaz. Tehlikeli reset_service_areas/default_session_price işlemleri izin listesinde değildir. fresh, refresh, rollback, seed ve eski kullanıcı Story'lerini özel ID'lerle onarma işlemleri çalıştırılmaz. Kullanıcı verisi silinmez.

## STOP veya hata olursa

`STOP: Canlı dosya bilinen sürümlerden farklı` ya da şema çakışması çıkarsa kontrolü atlama; yalnız hata satırını gönder. Farklı dosyayı/sütunu silip migration geçmişini elle değiştirme. .env, SQL yedeği ve şifreleri paylaşma.

Kaynak veya migration sonrası hata oluşursa bakım modu açık kalabilir. Script özel yedek yolunu yazar; inceleme yapılmadan otomatik rollback uygulanmaz. Yeterli sunucu alanı ve veritabanı yedek yetkisi gerekir. Sunucuda MySQL üzerinde gerçek kurulum henüz çalıştırılmadı; check çıktısı canlı uyumluluğu belirler.

## Yerel doğrulama

Paket kaynaklarının ayrı staging kopyasında SQLite bellek veritabanıyla **135 test / 2.069 assertion geçti**. PHP sözdizimi kontrolü 510 dosyada temiz; kurucu bash syntax, dosya hash'leri ve ZIP CRC kontrol edildi. Bunlar canlı MySQL kurulumu veya gerçek hesapla yayın kabul testinin yerine geçmez.
