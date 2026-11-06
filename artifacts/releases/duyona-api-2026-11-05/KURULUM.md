# Duyona API — 5 Kasım 2026 toplu kaynak paketi

Bu paket ortak `backend-merged-2026-10-19/duyona-panel` çalışma klasörünün güncel sunucu kaynaklarını içerir. Son sohbetlerdeki hesap güvenliği, favori yöneticiler, hashtag arama, gönderi etiketleri/repost izinleri, yorum/mesaj düzenlemeleri ve Story yayınlama API'si dahildir. Mobil ekranlar ve iOS/Android uygulama kodu API sunucusuna yüklenmez; bu klasöre aktarılmamış başka projeler kapsam dışındadır.

## 1. Yükleme

Plesk **Ana dizin** bölümüne `duyona-api-2026-11-05.zip` yükleyin. `api.duyona.com`, `httpdocs` veya `public` içine yüklemeyin. ZIP'i Ana dizinde açın; sonuç `duyona-api-2026-11-05` klasörü olmalı. `payload` klasörünü elle canlıya kopyalamayın.

SSH/Plesk terminalinde, normal site kullanıcısı olarak:

```bash
cd ~
# Panelde arşivi açmadıysanız:
unzip duyona-api-2026-11-05.zip
bash duyona-api-2026-11-05/install.sh check "$HOME/api.duyona.com"
```

`$HOME/api.duyona.com` ekran görüntüsündeki yerleşime göredir. `artisan`, `.env`, `vendor` farklı bir dizindeyse gerçek Laravel kökünü kullanın. ZIP'i ikinci kez açmanız gerekmez.

Script bulunan Plesk PHP 8.3/8.2/8.4 sürümlerinden birini seçer, yoksa terminaldeki PHP'yi kullanır. Alan adının PHP sürümü farklıysa aynı sürümün tam yolunu açıkça verin:

```bash
PHP_BIN=/opt/plesk/php/8.3/bin/php bash duyona-api-2026-11-05/install.sh check "$HOME/api.duyona.com"
```

Kontrol PHP 8.2+, gerekli eklentiler, mevcut MySQL/MariaDB, InnoDB, dosya bütünlüğü, eski migration geçmişi ve şema çakışmalarını denetler. `CHECK OK` çıkmadıysa **apply çalıştırmayın**; hata satırlarını paylaşın. `.env`, SQL yedeği veya şifreleri paylaşmayın. Eksik migration kaydını elle ekleyerek kontrolü atlamayın.

## 2. Kurulum

`CHECK OK` sonrası:

```bash
cd ~
bash duyona-api-2026-11-05/install.sh apply "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

PHP_BIN ile kontrol yaptıysanız apply komutunda da aynı değişkeni kullanın. Composer otomatik bulunamazsa `COMPOSER_BIN=/usr/lib/plesk-9.0/composer.phar` gibi sunucuda mevcut tam yolu belirtin. Root gerekmez; yazma izinleri site kullanıcısına ait olmalıdır.

Kurulum sırası:

1. Kontrolleri tekrar yapar ve eşzamanlı kurulum kilidi alır.
2. Kısa süreli bakım modunu açar. Devam eden işler ve veritabanına yazan diğer uygulamalar için uygun bakım zamanı seçin.
3. Web kökü dışındaki 0700 özel dizine MySQL veritabanını, kodu, `.env`, vendor ve mevcut medyayı yedekler. DB şifresini terminale veya komut argümanına yazmaz. Yedek aracı/yetkisi/disk alanı yeterli değilse kodu değiştirmez.
4. Yalnız manifestteki kaynak dosyalarını kopyalar; klasörleri topluca silmez.
5. `composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction --no-scripts` çalıştırır. Sürümler `composer.lock` ile sabittir; update/setup/key:generate çalıştırılmaz.
6. `migrations.txt` içindeki 24 incelenmiş migration'ı tek tek çalıştırır. Uygulanmış kayıtlar Laravel tarafından atlanır.
7. Rotaları ve şemayı doğrular, queue restart sinyali gönderir ve bakım modunu kapatır.

Mevcut kodda `env()` çağrıları config dışında da bulunduğu için `config:cache` uygulanmaz. Oturum/veri önbelleklerini topluca temizleyen `cache:clear`/`optimize:clear` kullanılmaz. PHP-FPM/OPcache'i Plesk'ten yenileyin; terminal PHP'sinde opcache reset web sürecini yenilemez.

## 3. Veri koruması ve atlanan işlemler

- `.env`, APP_KEY, mevcut kullanıcı medyaları ve veritabanı pakette yoktur; üzerlerine yazılmaz.
- `migrate:fresh`, `migrate:refresh`, toplu rollback, db:seed, demo kullanıcı/seans seed işlemleri yapılmaz.
- `2026_10_10_170000_reset_service_areas_to_catalog` veri sildiği için çalıştırılmaz. Kaynakta açık izin koruması da geri eklendi.
- `2026_10_19_120000_default_session_price_for_psychologists` mevcut ücretleri değiştirdiği için otomatik çalıştırılmaz.
- `stories:secure-legacy-media` otomatik çalıştırılmaz. Eski Story dosyalarını taşır; mevcut eski public URL'lerin gizlilik durumu ayrıca incelenmelidir. Yeni yüklemeler özel depoda ve yetkili medya rotalarındadır.
- DemoLiveRoomSeeder yalnız mevcut admin aracının sınıf bağımlılığı olarak paketlidir; kurulum çalıştırmaz. Diğer demo/kişisel seed dosyaları dahil değildir.
- `.git`, vendor, node_modules, cache/log, eski ZIP/yedek dosyaları ve çakışan eski Room controller kopyası dahil değildir. Sunucudaki ilgisiz dosyalar silinmez.

## 4. Story paylaşımı için sunucu ayarları

Yeni API 30 MiB JPEG/PNG veya H.264/AAC MP4 kabul eder; video için kapak görseli gerekir. Plesk'te **web PHP** için `upload_max_filesize=40M`, `post_max_size=48M` ve uygun nginx/Apache istek boyutu sınırını ayarlayın. CLI PHP değerleri web PHP değerlerini kanıtlamaz.

Video doğrulaması için sunucuda `ffprobe` ve PHP `proc_open` gerekir. Paket ffmpeg/ffprobe kurmaz. `ffprobe -version` ile mevcut yolu bulun; gerekiyorsa canlı `.env` içine `STORY_FFPROBE_BINARY=/usr/bin/ffprobe` gibi **gerçekte bulunan** yolu ekleyin. Eksikse fotoğraf paylaşım protokolü kullanılabilir, video yeteneği kapalı bildirilir.

GIPHY anahtarı bu pakette yoktur; gerçek GIF araması tamamlanmış değildir. Android medya export'u tamamlanmadan Android paylaşımı açılmamalıdır.

## 5. Yayın sonrası kontrol

```bash
# PHP_BIN değerini kuruluma uygun seçin:
/opt/plesk/php/8.3/bin/php "$HOME/api.duyona.com/artisan" route:list --path=stories
curl -sS -o /dev/null -w '%{http_code}\n' -H 'Accept: application/json' \
  https://api.duyona.com/public/api/stories/publishing-capabilities
```

Oturumsuz son çağrı **401** dönmelidir; 404/405 yanlış rota/eski kod, 500 sunucu hatası, 503 bakım modu anlamına gelebilir. 401 gerçek paylaşımın başarılı olduğunu kanıtlamaz. Yetkili test hesabıyla capabilities 200, JPEG/MP4 yükleme, yayınlama, tekrar deneme/idempotency, yakın arkadaş/gizlilik ve ana sayfa yenileme ayrıca test edilecek. Mobil Phase 07 bağlantısı henüz tamamlanmadı; bu ZIP backend hazırlığıdır. Phase 08'e geçilmedi.

Giriş, şifre/e-posta kodu teslimi, yorum/DM, favoriler, bildirimler ve rezervasyonlar için kısa canlı kontrol de yapın. Mevcut cron/queue ayarları otomatik değiştirilmez. Scheduler için var olan `artisan schedule:run` görevini koruyun; ikinci kopya eklemeyin.

## Hata / geri dönüş

Kurulum hata verirse bakım modu açık kalabilir. Ekrandaki yedek yolunu ve gizli bilgi içermeyen hata satırlarını paylaşın. Migration'ın bazı adımları uygulanmış olabilir; komutu körlemesine tekrarlamayın, `artisan up` ile yarım kurulumu yayına açmayın.

Yedeklerde `application.tar.gz`, `database.sql`, DB SHA256 ve eklenen dosyalar listesi bulunur. Geri dönüşte önce hangi adımların uygulandığı belirlenir; kod ve bağımlılıklar yedekten geri alınır. Yalnızca eklenen tablolar/sütunlar için otomatik rollback yapılmaz. SQL yedeğini doğrudan geri yüklemek yedekten sonraki kayıtları kaybettirebileceğinden ayrıca planlanmalıdır. Bu paket otomatik DB geri yüklemez.

Kaynaklar: [Laravel 12 deployment](https://laravel.com/framework/docs/12.x/deployment), [Plesk PHP CLI](https://docs.plesk.com/en-US/onyx/administrator-guide/web-hosting/php-management/running-php-scripts-from-the-command-line.76345/).
