# Phase 11 — Etkileşimli Story sticker'ları

Bu paket anket, soru kutusu, emoji kaydırıcısı ve geri sayım desteğini ekler. Canlı sunucuda kurulmuş/doğrulanmış değildir. Fiziksel cihaz kabulünü kullanıcı yapar. Yeni mobil sürüm, `widgets_version: 1` doğrulanmadan bu sticker'ları yayımlamaz.

Ön koşul: mevcut Story upload/publish/receipt ve interactions backend'i kurulu olmalı. Paket önceki metin içi @mention backend eklemesini de içerir. Bilinen eski dosya hash'leri veya paketin kendi sürümü kabul edilir. Başka bir sohbetin arşiv/müzik/backend paketi aynı dosyaları değiştirmişse STOP verir; hash denetimini kaldırmayın, güncel kaynakla birleştirme gerekir.

ZIP'i Plesk kullanıcısının Ana dizinine yükleyin. Laravel/API dizini dışında açın. Mevcut kurulumdaki API yolu `$HOME/api.duyona.com` ise:

```bash
cd ~
unzip story-interactive-stickers-2026-11-05.zip
bash "$HOME/story-interactive-stickers-2026-11-05/install.sh" check "$HOME/api.duyona.com"
bash "$HOME/story-interactive-stickers-2026-11-05/install.sh" apply "$HOME/api.duyona.com"
```

PHP yolu farklıysa komutların başına `PHP_BIN=/gercek/php/yolu` ekleyin. Paket varsayılan olarak `/opt/plesk/php/8.3/bin/php` kullanır. Composer authoritative classmap yeni sınıfları engelliyorsa kurulum durur; standart `composer dump-autoload --no-dev --optimize` ile PSR-4 fallback açıldıktan sonra check/apply tekrarlanabilir.

## Yapılan değişiklikler

- İki mevcut Story PHP dosyası güncellenir; beş yeni PHP dosyası eklenir.
- `routes/api.php` bütünüyle değiştirilmez: mevcut authenticated Story capability route'unun hemen önüne yalnız `story_widgets.php` include'u eklenir. Diğer API route'ları korunur.
- Yalnız `2026_11_05_230000_create_story_widget_responses.php` migration'ı çalışır. Mevcut kullanıcı/Story tabloları değiştirilmez veya silinmez. Yeni tabloda `(story_id, sticker_id, user_id)` benzersiz anahtarı vardır.
- Kaynak ve route yedeği `$HOME/duyona-private-backups/` altına alınır. `.env` kopyalanmaz/değiştirilmez. Yedek dizini web kökü içinde olamaz.
- Kısa bakım modu, route cache temizliği ve queue restart uygulanır. Başarısızlıkta bakım modu otomatik açılmaz; yedek yolu basılır. Migration rollback veya veri silme çalıştırmayın. Gerekirse kaynak yedeğini bakım modunda geri yükleyin; yeni yanıt tablosu/verileri korunabilir.

## Kurulumdan sonra kabul

Plesk'ten PHP-FPM/OPcache yenileyin. Oturum açılmış `GET /api/stories/publishing-capabilities` cevabında `widgets_version: 1`, `interactions_version: 1`, `text_mentions_version: 1` doğrulanmalı. Yeni migration kaydı ve `story_widget_responses` tablosu bulunmalı.

İki test hesabıyla şu senaryoları kullanıcı doğrulamalı:

1. Bir Story'ye 2–4 seçenekli anket, soru, kaydırıcı ve tarih/saatli geri sayım ekleyin. Taşıyın/büyütün/döndürün. JPEG/MP4'te görsellerini kontrol edip yayınlayın.
2. Diğer hesaptan Viewer'da oy, soru yanıtı ve emoji kaydırıcısı kullanın. Soru yanıtı DM değildir; yalnız Story sahibi sonuç panelinde görür.
3. Yanıt sonrası ağ bağlantısını kesin/açın ve aynı gönderimi tekrar deneyin. Yeni bir oy/yanıt satırı oluşmamalı; farklı oyla tekrar giriş 409 ile reddedilmeli. Her kullanıcı her sticker'a bir kez yanıt verir.
4. Sahibinden sonuçları ve katılımcıları açın. Başka kullanıcı sonuç listesini alamamalı. Yakın Arkadaşlar, gizli hesap, engel ve üyelik kaldırma senaryolarını deneyin.
5. Test ortamında süre dolumunda yeni yanıtın 410 ile reddedildiğini doğrulayın. Canlı kullanıcı Story'sinin tarihini test için değiştirmeyin.

Geri sayım canlı Viewer'da sunucu saati farkıyla ilerler. Export, başlık ve hedef tarih/saat görselini taşır. Sonuç listesi 50'lik sayfalardır; kişisel yanıtlar yalnız sahibine döner.

API: `GET /api/stories/{story}/stickers/{sticker}`; sahibi için `?results=1&cursor=...`; yanıt için `PUT /api/stories/{story}/stickers/{sticker}/answer` ve `{"answer":...}`. Anket `optionId`, soru `text`, kaydırıcı `value` (0–1) alır. Kimlik gövdeden alınmaz; Sanctum oturumundan belirlenir. Geri sayım yanıt kabul etmez.
