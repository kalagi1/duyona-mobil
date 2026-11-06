# Stories Phase 07 — paylaşım ve sunucu video uyumluluğu

5 Kasım 2026. Kod ve otomatik doğrulama tamamlandı; fiziksel iPhone kabulü kullanıcının açık isteğiyle kullanıcıya bırakıldı. Phase 08 uygulanmadı.

## Güncel yeniden doğrulama — 5 Kasım 2026

- Fiziksel iPhone geliştirme oturumundan mevcut authenticated apiClient ile aktif `https://api.duyona.com/public/api` sorgulandı. `publishing-capabilities` **200** döndü: protocol_version=1, owner_id=16, max_bytes=31457280, image/jpeg, video_supported=true, public/close_friends ve 3 yakın arkadaş. Bu, canlı capability doğrulamasıdır; gerçek yükleme/yayın kabulü değildir. Oturum anahtarı rapora alınmadı.
- CoreDevice envanterinde erişilebilir eşlenmiş model iPhone 13 (iPhone14,5). Hermes oturumu fiziksel `/var/mobile/` depolaması kullanıyor; Inspector cihaz adı `iPhone`. Bu iki envanterin cihaz kimlikleri bire bir eşleştirilmedi.
- Kullanıcı test hesabı sorusuna **“ben yaparım”** yanıtını verdi. Bu nedenle bu yeniden doğrulamada canlı upload/publish POST gönderilmedi, kullanıcı kayıtları/medyası silinmedi. JPEG/MP4 gerçek yayın, bağlantı kesintisi sonrası retry, ana sayfa güncellemesi ve ikinci hesapla gizlilik kabulü kullanıcı testini bekliyor.
- Hata düzeltmesi: sahne kaydı başarısız olunca paylaşımın Yeniden dene işlemi aynı kalıcı kayıt adımını tekrar çalıştırır. Disk hatası sürerken export/upload/publish başlamaz. Yeni regresyon testi bunu ve depolama düzeldikten sonra tek yayın çağrısını doğrular.
- Son kontroller: **80/80 Story testi**, **277/277 uygulama regresyonu**, Story TypeScript ve ESLint başarılı. Yerel backend `vendor/bin/phpunit --filter StoryPublishingTest --display-warnings`: **13 test / 113 assertion, başarılı**. Bu testler izole SQLite ve test depolamasındadır; canlı backend gizlilik kabulünün yerine geçmez. Artisan sarmalayıcı ortam dosyası uyarıları gösterdi; doğrudan PHPUnit koşusu uyarısız geçti.
- Android paylaşımı kapalı; Phase 08'e geçilmedi. Sunucu yeniden dağıtılmadı. Aşağıdaki önceki test sayıları ve dağıtım notları tarihsel kayıttır; canlı video capability artık true olarak doğrulanmıştır.

## Önceki uygulama ve doğrulama kaydı

## Sunucu durumu ve uyumluluk

Kullanıcının terminal çıktısında toplu backend kurulumu başarılı, beş yeni migration uygulanmış ve uygulama bakım modundan çıkmıştı. Ardından yapılan oturumsuz canlı `GET /public/api/stories/publishing-capabilities` kontrolü 401/Unauthenticated döndü; önceki 405 kaldırılmıştı. Bu, gerçek hesapla yayın kabul testi değildir.

AlmaLinux 8.10/Plesk sunucusunda erişilebilir ffprobe bulunamadı. Gönderi videosu PHP dosya yükleme/depolama yolu ile çalışıyor, sunucuda yeniden kodlama gerektirmiyor. Story için de cihazdaki gerçek JPEG/MP4 export yüklenir; yeniden kodlama eklenmedi. Story'nin özel depolama, yetkili dosya erişimi ve idempotent yayın protokolü korunmuştur; gönderilerin public depolama yolu Story için kullanılmaz.

Mevcut Composer bağımlılığı getID3 ile alternatif PHP doğrulama yolu eklendi. Yeni sistem paketi/Composer bağımlılığı yoktur. MP4 atom sınırları, tamamlanmış container, tek H.264 video, isteğe bağlı tek AAC ses, pozitif süre/kare sayısı, çözünürlük ve kapak eşleşmesi kontrol edilir. Parçalı MP4 reddedilir. getID3 yolu **metadata doğrulamasıdır; her sıkıştırılmış kareyi çözümlediği iddia edilmez**. ffprobe kullanılabilen sunucularda eski yol korunur.

Dağıtım: `artifacts/releases/story-video-compat-2026-11-05.zip`. Yalnız StoryMediaValidation.php ve StoryPublishingController.php değişir. Mevcut dosya hash'leri farklıysa durur, güncellemeden önce iki dosyayı yedekler. Yerleşik sentetik video/kapak ile PHP denetimini çalıştırır; bu test sunucuda Story oluşturmaz. .env, DB migration, mevcut kullanıcı medyası veya gönderi kodu değişmez. **Bu küçük yamanın canlıya kurulması kullanıcı tarafından henüz doğrulanmadı.**

## Mobil akış

- Hikâyen/Yakın Arkadaşlar, backend capability ve hesap kimliği doğrulanınca açılır. Yakın arkadaş listesi boşsa mevcut liste düzenleme ekranına bağlantı verilir.
- Paylaşmadan önce sahne yazımı beklenir, Phase 06 gerçek export'u aynı SnapshotRenderer/native encoder üzerinden çalışır. Kaydet/gestures ile eşzamanlı işlem engellenir.
- Export dosyası ve video kapağı mevcut authenticated apiClient üzerinden multipart yüklenir; yalnız geçerli server publish receipt başarıdır. İlerleme, durdurma ve hata/tekrar deneme vardır.
- İşlem kimliği hesap + sahne + revision + audience için kalıcı ve deterministiktir. Yanıt kaybında önce publication receipt, sonra upload lookup kontrol edilir. 404 dışındaki hatalar “yok” sayılmaz. Yeni ID ile kör tekrar yapılmaz. Server upload/publish unique anahtarları ikinci kaydı engeller.
- Uygulama arka plana geçince yerel iş durdurulur; gönderilmiş isteğin sunucuda tamamlanmış olabileceği açıkça belirtilir. Retry aynı işi doğrular.
- Hesap değiştirme, bozuk yerel işlem dosyası, eski revision/yanlış export ve boyut sınırı hataları güvenli şekilde durur.
- Başarıdan sonra owner'a özel Story feed sorgusu yenilenir; bu yenilemenin hatası yayın başarısını geri almaz. Ana sayfada aktif sayı/halka güncellenir, sona ermiş Story sayılmaz. Hikâyen + halen kamera girişidir; Viewer geliştirilmedi.
- Android için paylaşım runtime'da kapalıdır. GIPHY anahtarı eksikliği çözülmüş gösterilmez.

## Otomatik doğrulama

- Story modülü: **79 test başarılı**; kayıp upload/publish yanıtı, retry, iptal, hesap ayrımı, disk hatası, bozuk kayıt, iOS URI yeniden eşleme ve Android engeli dahil.
- Uygulama genel regresyonu: **277 test başarılı**.
- Backend: **116 test / 1.876 doğrulama başarılı**, bellek içi SQLite.
- PHP `proc_open` devre dışıyken Story backend: **12 test / 101 doğrulama başarılı**. Gerçek sentetik H.264/AAC MP4, hash ile byte koruması, gizlilik, retry ve bozuk medya reddi dahil.
- Küçük yamanın check.php dosyası `proc_open` kapalı ortamda gerçek MP4 ile başarılı; canlı DB'ye yazmadı. Bash/PHP sözdizimi kontrolü başarılı.
- Story TypeScript ve ESLint temiz. Expo iOS bundle başarıyla üretildi (`/tmp/duyona-phase07-ios-export`). Native export kodu/dependencies değişmedi; yeni native build gerektiren değişiklik yok.

## Kullanıcının yapacağı kabul

Sunucu yamasını Ana dizine yükleyip paket içindeki kurulum komutunu çalıştırın. Development uygulamasında Reload yapın. Fotoğraf, video/ses ve kolajı düzenleyip Hikâyen/Yakın Arkadaşlar ile paylaşın; başarı, ana sayfa aktif sayı ve internet kesintisi sonrası retry kontrolünü yapın. Yakın arkadaş ve özel hesap görünürlüğünü farklı hesapla sınayın. Android'de paylaşım kapalı kalmalı.

Gerçek hesapla yükleme/yayın, fiziksel dokunma, sunucuda web-PHP capability ve uçtan uca görüntüleme kullanıcı kabulü bekliyor. Eski public Story dosyaları bu yamayla taşınmaz; yeni özel medya kuralları eski public URL'leri geriye dönük kapatmış sayılmaz.

Kaynak: [getID3 özellikleri](https://github.com/JamesHeinrich/getID3). Sunucu kısıtına uyum metadata denetimidir; codec çözücü yerine geçmez.

## 2026-11-05 — Canlı 24 saat hatası ve onarım paketi

Canlı receipt GET yanıtları: kullanıcı 16'nın Story 109/110/111 kayıtları yayınlanmış; expires_at − created_at = 10800 saniye. Kimlikler geçerli. Kullanıcının SHOW FULL COLUMNS çıktısı stories.expires_at için DEFAULT current_timestamp(), Extra `on update current_timestamp()` doğruladı. DB oturumu SYSTEM (+03), Laravel UTC. Medya yolu ikinci UPDATE ile yazıldığında DB expiry'yi şimdiki saate çekiyor. [MySQL otomatik TIMESTAMP davranışı](https://dev.mysql.com/doc/refman/8.0/en/timestamp-initialization.html) bu eski varsayılanı açıklıyor.

`2026_11_05_200000_fix_story_expiry_auto_update.php`: stories ve story_uploads için açık DEFAULT CURRENT_TIMESTAMP ile ON UPDATE kaldırılır. Saat dilimi, mobil 24 saat kontrolü ve controller değişmez. Veri silinmez. Ayrı dağıtım `artifacts/releases/story-expiry-fix-2026-11-05.zip`: önce özel şema/kayıt yedeği, yalnız bu migration, ardından sadece gözlenen üç kayıtta sahip/anahtar/eski tarih kontrolüyle oluşturulma +24 saat onarımı. Aynı kimlikler, medya, updated_at ve receipt korunur; silinmiş kayıt yaratılmaz. İlgisiz bekleyen migration çalışmaz.

Doğrulama: izole MariaDB 10.4.28, explicit_defaults_for_timestamp=0 ve +03:00 ile 10800 saniye hatası yeniden üretildi. Gerçek migration ve paket onarımı çalıştı; tekrar onarım etkisiz; başlık ve published_at güncellemelerinde süre sabit; ilgisiz kayıt korundu. Gerçek StoryPublishingController + MariaDB yeni yayın/retry testinde 201/200, aynı kimlik, 86400 saniye ve tek yayın doğrulandı. Bu kontrol izole sentetik yükleme kullandı; canlı kullanıcı adına paylaşım yapılmadı.

Backend: 117 test, 1888 assertion geçti. Mobil Story: 79 test geçti. Canlı kurulum ve fiziksel paylaşım testi kullanıcıda; paket henüz canlıda uygulanmış kabul edilmiyor.

## 2026-11-05 — Sessiz, ekranlardan bağımsız paylaşım

Paylaşım düğmesi artık düzenlemeleri ve yayın isteğini cihazda kalıcı olarak kaydettikten sonra ana sayfaya döner. Fotoğraf/video/kolaj export ve upload işlemi root seviyesindeki tek sıralı kuyrukta yürür. Mevcut SnapshotRenderer/exporter kullanılır; editörün unmount olması işi iptal etmez. Tam ekran yayın durumu, başarı onayı ve 24 saat açıklaması kaldırıldı. Hikâyen altında küçük yükleme göstergesi ve yalnız hatada tekrar deneme vardır. Başarıda gösterge kalkar, feed yenilenir.

Kuyruk kendi dosyasına kaydedilen composition/revision, hedef kitle ve idempotency kimliğini korur. Eşzamanlı işler sırayla çalışır. Belirsiz POST yanıtında yeniden deneme önce receipt sorgular. Uygulama işletim sistemi tarafından arka plana alındığında iş güvenli şekilde duraklar; ön plana dönünce aynı anahtarla devam eder. OS uygulamayı kapatmışken kesintisiz native background transfer iddiası yoktur. Yeniden açılış yalnız yeni kuyruğa açıkça teslim edilmiş bekleyen işleri yükler; eski editör denemeleri ve bitmiş işler yeniden yayınlanmaz. Hesap değişimi/çıkış aktif işi durdurur. Kullanıcı verisi ve backend değiştirilmedi.

Doğrulama: 102 Story testi ve 277 uygulama regresyon testi geçti; Story TypeScript ve ESLint temiz. iOS production Hermes export başarılı: `/tmp/duyona-story-background-ios`. İlk paket denemesi disk yetersizliğiyle durdu; yalnız bu çalışmaya ait geçici dosyalar temizlenerek yeniden başarıyla üretildi. Testler kalıcı devirden önce gezinmeme, ekran aboneliği kapanınca yüklemenin sürmesi, çift dokunma, bağlantı yanıtı kaybı, retry/receipt, kuyruk sırası, hesap izolasyonu, yeniden açılış, disk hatası ve Android paylaşım engelini kapsar. Fiziksel iPhone UI/export karşılaştırması bu değişiklik için yapılmadı; kullanıcının tercihi doğrultusunda gerçek paylaşım testi kullanıcıda.
