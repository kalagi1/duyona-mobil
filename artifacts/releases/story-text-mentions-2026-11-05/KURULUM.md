# Story metin içi etiket güncellemesi

Önce 08.2 backend bulunmalı. Arşiv/öne çıkanlar veya başka paket bu iki dosyayı değiştirdiyse kurulum STOP verir; hash kontrolünü atlamayın. Güncel backend ile yeniden paketlenmelidir.

ZIP’i sunucunun Ana dizinine yükleyip orada açın. API dizininin içine açmayın.

```bash
cd ~
unzip story-text-mentions-2026-11-05.zip
bash "$HOME/story-text-mentions-2026-11-05/install.sh" check "$HOME/api.duyona.com"
bash "$HOME/story-text-mentions-2026-11-05/install.sh" apply "$HOME/api.duyona.com"
```

Yalnız StoryInteractions.php ve StoryPublishingController.php değişir. Önce dosya yedeği alınır. Migration, kullanıcı verisi silme veya .env değişikliği yapılmaz. Web OPcache timestamp denetimi kapalıysa Plesk’ten PHP-FPM yenilenmelidir.

Kabul: publishing-capabilities `text_mentions_version:1` döndürmeli; çok satırlı metinde iki ayrı kullanıcı seçerek Story yayımlayın, Viewer’da her etiketi açın. Mobil uygulama bu capability olmadan metin mention’lı paylaşımı devreye almaz. JPEG/MP4’ün kendisi bağlantı taşımaz; dokunma hedefleri yetkili Story metadata’sıyla çalışır.

Yerel backend testleri geçmiştir; canlı sunucuda kurulum yapılmamıştır. Önceki sürüme dönüşte özel yedekteki iki dosyayı bakım modunda geri yükleyin; veritabanı rollback’i gerekmez.
