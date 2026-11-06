# Story sahibinin kendi çıkartmalarıyla etkileşimi — 6 Kasım 2026

Bu paket, live-upgrade.sh ile güncellenmiş mevcut Duyona backend'i içindir. Önceki anket ve Story etkileşim düzeltmelerini de içerir. Yeni migration veya bağımlılık kurulumu yoktur.

- Story sahibi kendi anketine oy verebilir, soru kutusuna yanıt yazabilir ve emoji kaydırıcısına tepki verebilir.
- Her kullanıcı ve çıkartma için tek yanıt korunur. Aynı isteğin yeniden gönderilmesi ikinci kayıt oluşturmaz. Sahibin yanıtları da sonuçlarda görünür.
- Zinciri başlatan kişi kendi Sen de Ekle konusuna yeni bir Story ile katılabilir. Her kullanıcı gibi bir kez katılır; ağ hatasında aynı paylaşım tekrarlandığında mükerrer yayın oluşmaz.
- Başkalarının soru yanıtları için gizlilik izinleri, engelleme, süre ve içerik denetimleri korunur. Kişinin kendi yanıtı kendisine bildirim göndermez.
- Geri sayım bir yanıt türü değildir; tarih ve kalan süre gösterimi devam eder. Bağlantı, konum ve kişi etiketlerinin mevcut açılma davranışı korunur.

## Kurulum

ZIP'i api.duyona.com klasörüne yükleyin. Terminalde:

```bash
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-story-owner-interactions-2026-11-06.zip -d "$HOME/duyona-story-owner-interactions-2026-11-06"
bash "$HOME/duyona-story-owner-interactions-2026-11-06/apply.sh"
```

Script mevcut üç controller'ı duyona-ozel-yedekler altında yedekler, üretim ve sözdizimi kontrollerinden sonra bakım modunda dosyaları uygular, önbelleği yeniler ve uygulamayı açar. Bakım moduna geçtikten sonra hata olursa bakım modu açık kalır; çıktıyı incelemeden elle açmayın. .env, APP_KEY, medya, veritabanı şeması ve cron kayıtları değiştirilmez. Gerekirse Plesk üzerinden web PHP-FPM/OPcache süreçlerini yenileyin.

Mobil uygulamada da güncel kod çalışmalıdır. Kendi Story'nizde anket, soru ve emoji kaydırıcısına yanıt verin; sonuçlarda bir kez göründüğünü ve yeniden açıldığında yanıtın korunduğunu kontrol edin. Kendi zincirinize galeriden bir Story ekleyip konunun korunduğunu doğrulayın. Başka hesapla gizlilik ve yanıt izinlerini kontrol edin.

Bu ek paket canlıda henüz çalıştırılmadı. Fiziksel cihaz kabul testleri kullanıcıya aittir.
