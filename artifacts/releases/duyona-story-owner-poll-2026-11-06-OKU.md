# Kendi Story anketine oy verme — 6 Kasım 2026

Story sahibi kendi anketine bir kez oy verebilir. Oyu sonuçlara dahil edilir; aynı isteğin tekrar gönderilmesi ikinci oy oluşturmaz. Sonuçları görme yetkisi korunur. Bu izin soru kutusuna veya emoji kaydırıcısına kendi kendine yanıt vermeyi açmaz. Süresi dolmuş veya moderasyona alınmış Story yeni oy kabul etmez.

Bu paket önceki Story etkileşim düzeltmelerini de içerir ve live-upgrade.sh ile yükseltilmiş mevcut backend üzerine uygulanır. Yeni migration yoktur. Mobil uygulamada da güncel kod çalışmalıdır.

ZIP'i api.duyona.com klasörüne yükleyip terminalde çalıştırın:

```bash
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-story-owner-poll-2026-11-06.zip -d "$HOME/duyona-story-owner-poll-2026-11-06"
bash "$HOME/duyona-story-owner-poll-2026-11-06/apply.sh"
```

Script mevcut üç controller'ı duyona-ozel-yedekler klasörüne yedekler, üretim kontrolünden sonra bakım modunda yeni dosyaları uygular, önbelleği yeniler ve uygulamayı açar. Bakım moduna geçtikten sonra hata olursa bakım modu açık kalır; hata çıktısını inceleyin. .env, APP_KEY, kullanıcı medyası ve cron kayıtları değiştirilmez. Gerekirse web PHP-FPM/OPcache süreçlerini Plesk üzerinden yenileyin.

Kontrol: Kendi hesabından aktif bir Story anketine oy verin, seçimin işaretlendiğini ve yanıtlar listesinde bir kez göründüğünü doğrulayın. Story'yi yeniden açtığınızda oy korunmalı. Başka bir hesaptan verilen oy da toplama eklenmeli.

Bu ek paket canlı sunucuda henüz çalıştırılmadı. Fiziksel cihaz kabul testleri kullanıcıya aittir.
