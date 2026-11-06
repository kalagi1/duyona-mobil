# Story kullanıcı avatarları — 6 Kasım 2026

Bu paket, live-upgrade.sh ile güncellenmiş mevcut backend üzerine uygulanır. Önceki Story sahibi etkileşim ve zincir düzeltmelerini de içerir. Yeni migration veya bağımlılık kurulumu yoktur.

Zincir katılımcıları ve sahibin görebildiği anket/soru/emoji yanıtları API üzerinden gerçek profile_image ve avatar_url alanlarını alır. Görüntüleme izinleri ve sahibine özel yanıt erişimi korunur; gizli katılımcıların fotoğrafları gönderilmez. Silinen kullanıcıların yanıtlarında profil null olarak döner.

Güncel mobil kod, katılımcı/yanıt listelerinde, kişi seçiminde, görüntüleyenlerde ve Story başlığında ortak avatar bileşenini kullanır. Fotoğraf yoksa veya yüklenemezse isim baş harfleri gösterilir. Eski API yanıtları fotoğraf alanı olmadan da açılır. Bildirimlerdeki mevcut gerçek kullanıcı avatarı akışı korunur.

## Kurulum

ZIP'i api.duyona.com klasörüne yükleyin, ardından terminalde:

```bash
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-story-avatars-2026-11-06.zip -d "$HOME/duyona-story-avatars-2026-11-06"
bash "$HOME/duyona-story-avatars-2026-11-06/apply.sh"
```

Script üç controller'ı duyona-ozel-yedekler altında yedekler, üretim ve sözdizimi kontrolünden sonra bakım modunda dosyaları uygular, önbelleği yeniler ve uygulamayı açar. Bakım moduna geçtikten sonra hata olursa bakım açık kalır; hata çıktısını inceleyin. .env, APP_KEY, kullanıcı medyası, veritabanı şeması ve cron kayıtları değiştirilmez. Gerekirse Plesk üzerinden web PHP-FPM/OPcache süreçlerini yenileyin.

Mobil uygulamada güncel kodu da çalıştırın. Fotoğraflı ve fotoğrafsız hesaplarla zincire katılma, anket/soru/emoji yanıtı ve görüntüleyenler listesini kontrol edin. Yanıt avatarları yalnızca Story sahibine açık sonuçlarda görünmelidir.

Bu ek paket canlı sunucuda henüz çalıştırılmadı. Fiziksel cihaz kabul testleri kullanıcıya aittir.
