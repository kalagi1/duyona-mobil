# Story Viewer 08.2 backend güncellemesi

Bu paket canlıya otomatik kurulmadı. Mobil uygulama desteği capability alanlarıyla denetler. Etkileşimli sticker hedefleri bu backend kurulduktan sonra **yeni paylaşılan** Story'lerde saklanır. Eski JPEG/MP4'lerin piksellerinden hedef uydurulmaz.

ZIP'i Plesk Ana dizine, API dizininin dışına yükleyin:

```bash
cd ~ &&
unzip -n story-viewer-082-2026-11-05.zip &&
bash "$HOME/story-viewer-082-2026-11-05/install.sh" "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

Kurulum mevcut PHP dosyalarının beklenen hash'lerle eşleşmesini ister. Farklıysa STOP verir; dosyaları zorla değiştirmeyin. Değişecek dosyaları ve stories/story_uploads şemasını web dışındaki özel dizine yedekler. Bakım modunda yalnız iki hedef migration çalışır: expiry otomatik güncellemesinin kaldırılması (önceden uygulanmışsa atlanır) ve nullable interactions JSON sütunu. Kullanıcı, mevcut Story, medya veya paylaşım kayıtları silinmez. Eski kısa süreli kayıtlar topluca değiştirilmez.

Yeni sözleşme: capability interactions_version=1, audience_update=true; publish/feed/receipt'te interactions; sahibine özel PATCH /stories/{story}/audience. Mention kullanıcı kimliği, konum ve HTTP(S) bağlantıları backend'de doğrulanır. Metadata idempotency hash'ine katılır. Şikâyet aktif görünür Story'lerle sınırlanır. Hedef kitle değişikliği süreyi yeniden başlatmaz; yayın onayı orijinal publication_audience bilgisini korur.

Kurulumdan sonra uygulamayı Reload yapın ve etiketli **yeni** Story paylaşın. Mention → profil, konum → harita, bağlantı → tarayıcıyı iPhone'da test edin. Silme ve yakın arkadaş erişimini ikinci hesapla kontrol edin. Sunucuda OPcache timestamp doğrulaması kapalıysa Plesk'ten PHP-FPM'yi yeniden başlatın; CLI cache temizliği web OPcache'i yenilemiş sayılmaz.

Başarı: STORY VIEWER 08.2 BACKEND GÜNCELLENDİ. Hata halinde yedek yolu ve çıktıyı inceleyin. Otomatik rollback sütunu silmez; interactions kullanıcı verisi içerdiği için geri alma hedefli inceleme gerektirir.
