# Phase 11 — Etkileşimli sticker'lar

5 Kasım 2026. Mobil ve backend kodu hazır; sunucuya dağıtım yapılmadı. Canlı oy/yanıt akışı doğrulanmış sayılmıyor. Fiziksel cihaz kabulü kullanıcıya bırakıldı. Bu çalışma Phase 12'ye geçmez.

## Yapılanlar

- Mevcut `kind: sticker` modeline 2–4 seçenekli anket, soru kutusu, emoji kaydırıcısı ve native tarih/saat seçicili geri sayım eklendi. Başlık/seçenekler ve üç tema düzenlenebilir. Aynı layer kimliği, transform, history, taslak ve `interactions` payload'ı kullanılıyor.
- Görseller mevcut `ObjectContent` üzerinden ortak JPEG/MP4 snapshot renderer'ına gider. Viewer aynı geometri/tema ile gerçek etkileşim arayüzünü baked medyanın üzerine yerleştirir. Geri sayım export'ta başlık/hedef tarihi, Viewer'da sunucu saat farkıyla canlı kalan süreyi gösterir.
- Viewer oy, özel soru yanıtı ve slider değerini mevcut authenticated API client ile gerçek Laravel uçlarına gönderir. Soru kutusu DM değildir. Sahibi katılımcı/yanıt listesini 50'lik sayfalarla açar; kişisel yanıtlar yalnız sahibine döner. Oy veren kullanıcı anket dağılımını / slider ortalamasını görür.
- Widget gesture'ları ve ağ isteği beklemeleri Viewer'ı ayrı ayrı duraklatır; parmağın kalkması devam eden isteğin beklemesini yanlışlıkla kaldırmaz.

## Backend kuralları

Yeni `story_widget_responses` tablosunda `(story_id, sticker_id, user_id)` benzersizdir. Kullanıcı her sticker'a bir kez yanıt verir. Aynı yanıtın tekrarı aynı kaydı döndürür; değiştirilmiş yanıt 409 ile reddedilir. İstemci belirsiz ağ hatasında ilk denemenin gövdesini korur.

Story satırı yazma transaction'ında kilitlenir. Kimlik Sanctum oturumundan gelir. Sahiplik, gizli hesap, çift yönlü engel ve Yakın Arkadaşlar üyeliği her istekte kontrol edilir. Sahibi kendi sticker'ına oy veremez. Süre dolumu / oluşturulma +24 saat sınırında yeni yanıt 410, silinen Story 404 döner. Soru yanıtlarına mevcut moderasyon uygulanır.

Widget paylaşımı `widgets_version: 1` doğrulanmadan render/upload/yayın aşamasına geçirilmez. Backend paketi önceki metin içi @mention eklemesini de içerir. Kurucu yalnız yeni yanıt tablosu migration'ını çalıştırır; mevcut kullanıcı/Story kayıtlarını silmez veya tarihlerini değiştirmez.

## Testler

- Story TypeScript ve ESLint geçti. Story testleri **208/208**; son değişen widget yolları ayrıca **12/12** hedefli testten geçti. Uygulama regresyonu **288/288**.
- Backend PHPUnit **136/136**, **2.073 assertion**. SQLite `:memory:` kullanıldı. On yeni widget testi gerçek Laravel controller/validator/DB yolunu, gerçek JPEG upload+publish metadata'sını, private sonuçları, tekrarları, unique index'i, moderasyonu, yetkisiz istekleri ve süre dolumunu kapsar.
- Kurulum korumaları **3/3**: bilinmeyen dosyalar/symlink hedefleri reddedilir; route yaması idempotent ve diğer route baytlarını korur. PHP ve bash syntax kontrolleri geçti.

## Açık işler

1. [Backend ZIP](../../artifacts/releases/story-interactive-stickers-2026-11-05.zip), [kurulum yönergesiyle](../../artifacts/releases/story-interactive-stickers-2026-11-05/KURULUM.md) sunucuya kurulup capability'ler doğrulanmalı. Açık development iPhone runtime'ı bulunmadığından authenticated canlı capability sorgusu tamamlanamadı. Üretim oylaması tamamlanmış sayılmıyor.
2. Kullanıcı iki test hesabıyla fiziksel kabulü yapmalı: dört türü aynı Story'ye ekleme, dönüşümler, gerçek JPEG/MP4 görseli, yayınlama, Viewer yanıtı, sahibinden sonuçlar, ağ kesintisi/tekrar, gizlilik ve süre dolumu. Bu fazda yeni sticker'larla gerçek iPhone export veya canlı oy oluşturulmadı.
3. MySQL eşzamanlı istek yük testi yapılmadı. Row lock ve unique index kodda var; otomatik testler tek süreçte SQLite üzerinde çalıştı.

Ham kanıtlar: [Story](../../artifacts/qa/stories-phase11/stories-tests.log), [uygulama](../../artifacts/qa/stories-phase11/app-tests.log), [backend](../../artifacts/qa/stories-phase11/backend-tests.log), [widget](../../artifacts/qa/stories-phase11/widget-tests.log), [kurucu](../../artifacts/qa/stories-phase11/package-tests.log), [canlı doğrulama durumu](../../artifacts/qa/stories-phase11/live-capabilities.json).
