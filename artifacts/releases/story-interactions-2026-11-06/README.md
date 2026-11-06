# Story etkileşim düzeltmesi — 6 Kasım 2026

Bu ek paket, aynı gün live-upgrade.sh ile güncellenmiş mevcut backend içindir. Üç controller içerir. Yeni veritabanı migration'ı veya bağımlılık kurulumu gerektirmez.

Soru kutuları sunucudaki kişisel ve genel yanıt izinlerine uyar. Widget yanıtları HTTP önbelleğine alınmaz. Sen de Ekle katılımcıları asıl zincir konusunu kullanabilir; sunucu farklı bir konu gönderilmesini reddeder. Eski uygulamaların “Sen de Ekle” etiketi desteklenir. Katılımcıların görünürlüğü mevcut Story gizlilik kurallarıyla korunur.

## Kurulum

ZIP'i api.duyona.com klasörüne yükleyin. Önceki canlı dosya ve DB yedeğinizi koruyun. Terminalde aşağıdakileri çalıştırın:

```bash
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-story-interactions-2026-11-06.zip -d "$HOME/duyona-story-interactions-2026-11-06"
bash "$HOME/duyona-story-interactions-2026-11-06/apply.sh"
```

Script üretim kontrolünü ve PHP sözdizimi denetimini yapar, mevcut üç controller'ı kullanıcının duyona-ozel-yedekler klasörüne yedekler, bakım modunda dosyaları değiştirir ve önbelleği yeniler. Bakım moduna geçtikten sonra hata olursa bakım modu açık kalır. Hata çıktısını incelemeden artisan up çalıştırmayın. .env, APP_KEY, storage ve kullanıcı medyası bu pakette bulunmaz ve değiştirilmez. Cron kayıtlarını tekrar eklemeyin.

Web PHP-FPM'de OPcache dosya değişikliklerini otomatik algılamıyorsa Plesk üzerinden ilgili alanın PHP işlemlerini yenileyin.

## Kontrol

Mobil uygulamanın güncel JavaScript kodunu da çalıştırın. Anket seçimi ve yüzdeleri, soru gönderimi/yanıtını görme, sahibin sonuç sayfalaması, emoji kaydırıcısı, geri sayım ve Sen de Ekle katılımını iki farklı hesapla deneyin. Soru yanıtlarını kapatıp ikinci hesaptan yeni yanıtın reddedildiğini kontrol edin. Daha önce verilmiş yanıtların ve eski zincirlerin açıldığını doğrulayın.

Yerel backend regresyonu: 208 test, 2845 doğrulama başarılı. Gerçek sunucuda bu ek paket henüz çalıştırılmadı; fiziksel cihaz kabul testleri kullanıcıya aittir.

Geri dönüşte script'in bildirdiği controller yedeğini aynı API controller klasörüne kopyalayın ve Laravel önbelleğini yenileyin. Bu paket veritabanı şemasını değiştirmez.
