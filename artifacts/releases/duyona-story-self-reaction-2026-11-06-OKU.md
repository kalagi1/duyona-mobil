# Kendi Story çıkartmana tepki — 6 Kasım 2026

Süresi dolmamış, moderasyonla kapatılmamış Story'nin sahibi; kendi emoji kaydırıcısına, anketine ve soru kutusuna ilk yanıtını verebilir. Aynı yanıtın tekrar gönderimi mükerrer kayıt oluşturmaz. Yanıtı değiştirme, başkasının gizli Story'sine erişim ve süresi dolmuş Story'ye tepki verme açılmaz. Güncel yanıt avatarı alanları da korunur.

Bu izin düzeltmesi yerel backend'de mevcut; bu paket canlıdaki eski StoryWidgetController.php dosyasını güncel sürüme taşır. Yeni migration, Composer kurulumu veya mobil build gerekmez (son kaydırıcı düzeltmesini içeren mobil sürümü kullanın).

ZIP'i Plesk'te `/var/www/vhosts/duyona.com/api.duyona.com` klasörüne yükleyin. ZIP'in backend klasörünü elle taşımayın; terminalde şunları çalıştırın:

```bash
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-story-self-reaction-2026-11-06.zip -d "$HOME/duyona-story-self-reaction-2026-11-06"
bash "$HOME/duyona-story-self-reaction-2026-11-06/apply.sh"
curl -fSs https://api.duyona.com/up
```

Script paket bütünlüğünü, PHP sözdizimini ve mevcut live-deploy.php ön kontrollerini denetler. Var olan controller'ı `duyona-ozel-yedekler` altına yedekler; kısa süre bakım modunda tek controller'ı değiştirip önbelleği yeniler, kuyruk yeniden başlatma sinyali gönderir ve uygulamayı açar. .env, kullanıcı fotoğrafları, veritabanı, cron ve diğer controller'lar değiştirilmez. Önceden bakım modunda olan uygulamada durur. Bakım başladıktan sonra hata olursa bakım açık kalır; hata çıktısını inceleyin.

Kurulumdan sonra mobilde Story'yi kapatıp yeniden açın. Henüz yanıt vermediğiniz kendi aktif Story'nizde emoji kaydırıcısını sürükleyip bırakın; yanıt sonuçlarda bir kez görünmelidir. `/up` yalnızca sağlık kontrolüdür; tepki akışını doğrulamaz. Eski mesaj sürerse Plesk'te `api.duyona.com` için PHP-FPM hizmetini yeniden başlatın (web OPcache'i yenilemek için); CLI'de opcache_reset web sürecini yenilemez. Hâlâ sürerse terminal çıktısını paylaşın.

Canlı kurulum ve fiziksel cihaz kabul testi burada yapılmadı.
