# Duyona Stories — Phase 08 Viewer

5 Kasım 2026. Phase 09 uygulanmadı. Canlı backend: `https://api.duyona.com/public/api`.

## Uygulanan akış

- `/story/viewer`: tek tam ekran 9:16 medya yüzeyi; üstte bölüm ilerlemeleri, avatar/kullanıcı adı, yakın arkadaş işareti, video ses kontrolü ve kapatma. Marka rengi `#B55239`.
- Sağ/sol kısa dokunuş önceki/sonraki Story'ye, kullanıcı sınırlarında komşu kullanıcıya geçer. İlk Story'ye geri dokunma süreyi yeniden başlatır; son Story sonrası Viewer kapanır. Basılı tutma duraklatır; aşağı sürükleme veya hızlı aşağı hareket kapatır. Kesilen gesture duraklatmayı temizler.
- Fotoğraf 5 saniye: yükleme tamamlanmadan sayaç başlamaz. Video Expo Video'nun gerçek `duration`, `timeUpdate`, ilk kare, buffering ve bitiş olaylarını kullanır. Kaynak değişince önceki oynatıcı kaldırılır. Arka plan, odak kaybı, yanıt klavyesi ve görüntüleyenler açıkken duraklar; fotoğraf sayacı arka planda geçen süreyi eklemez.
- Ana sayfada gerçek API kullanıcıları ve izlenen/izlenmeyen halkalar. Kamera girişi kendi avatarının + düğmesinde korunur. Profil avatarları aynı Viewer'ı ilgili kullanıcının Story'leriyle açar; uzun basma profil fotoğrafını büyütmeyi korur.
- Yalnız gerçek feed verileri kullanılır; medya adresi sunucunun yetkili `/stories/{id}/media` ucundan oluşturulur. Native medya isteğinde oturum başlığı vardır, disk medya önbelleği kapalıdır. Feed'deki keyfi bir URL'ye token gönderilmez. Hesap değişimi Viewer'ı yeniden başlatır; query anahtarları hesap içerir. Açılış, odak, foreground ve periyodik yenilemeler backend görünürlüğünü tekrar kontrol eder. Süre dolunca medya kaldırılır.
- Sunucu saatiyle, sunucunun bitişi ve oluşturulma +24 saatin erken olanı uygulanır. Eski caption metadata'sı overlay/kod gibi yorumlanmaz.
- Beğeni yalnız server yanıtıyla değişir. Yanıt kaybında toggle otomatik tekrarlanmaz; feed yenilenir ve yeniden açarak kontrol sunulur. Görüntüleme, medya hazır olduktan sonra gerçek seen endpoint'ine kaydedilir. Başarılı kayıt halkaları yeniler.
- Kendi Story'sinde görüntüleyenler gerçek owner-only endpoint'inden açılır; yükleme, boş liste ve tekrar deneme durumları vardır.
- DM yanıtı önce Story görünürlüğünü kontrol eder, mevcut `/messages/conversations` ile gerçek alıcıyı doğrular, mevcut `sendMessage` servisini kullanır. Story yorum endpoint'i, sahte yerel sohbet veya sahte gönderildi kaydı kullanılmaz. Belirsiz gönderim otomatik tekrarlanmaz; kullanıcı Mesajlar'a yönlendirilebilir.
- Aktif DM API'sinde yapılandırılmış Story alıntısı alanı yoktur. Gerçek mesajın metninde `Hikâyene yanıt · #ID` bağlamı taşınır. Sohbette zengin Story kartı/önizleme uygulanmış sayılmaz.
- Mevcut kamera, editör, export ve paylaşım kuyruğu akışı korunur. Android paylaşımı açılmadı. Sunucuda dağıtım/migration veya mevcut kullanıcı kayıtlarını silme yapılmadı.

## Test sonuçları

| Kontrol | Sonuç |
| --- | --- |
| Story modülü | 102 test başarılı; 14 yeni Viewer testi dahil |
| Uygulama genel regresyonu | 277 test başarılı |
| Story TypeScript / ESLint | Başarılı |
| iOS Expo bundle | Başarılı (`/tmp/duyona-phase08-ios-export`) |
| Yerel Story backend | 15 test / 144 assertion başarılı; SQLite `:memory:` ve izole test depolaması |

Viewer testleri: sunucu saati/24 saat sınırı, bozuk veri, ilk izlenmeyen seçimi, kullanıcılar arası ileri/geri sınırları, fotoğraf pause/zaman adımı, gerçek video oranı/ilk kare/buffering/hata, native listener temizliği, hold/swipe/gesture kesilmesi, yetkili medya başlıkları, yanlış alıcı/sahte sohbet reddi, gerçek DM servis entegrasyonu ve belirsiz like isteğinin tekrarlanmaması. Unit testlerde native/ağ sınırları mock'tur; bunlar fiziksel dokunma kanıtı değildir.

Backend testleri ayrıca seen idempotency, izlenmiş feed, görüntüleyenlerin yalnız sahibine açılması, like receipt/feed uyumu ve yakın arkadaşlıktan çıkarılınca feed/medya/seen/like erişiminin reddini doğrular. Bunlar canlı ikinci hesap kabulünün yerine geçmez.

## Fiziksel iPhone kanıtı

CoreDevice transferi erişilebilir eşlenmiş **iPhone 13 (iPhone14,5)** üzerinden yapıldı. Hermes probe fiziksel `/var/mobile/` deposunu doğruladı.

- Gerçek API fotoğraf Story'leri Viewer'da açıldı. İki gerçek uygulama ekran görüntüsü alındı: [kendi Story](../../artifacts/qa/stories-phase08/device/viewer-first.png), [diğer kullanıcının yanıt/beğeni alanı](../../artifacts/qa/stories-phase08/device/viewer-later.png). UI'da 9:16 medya, bölüm ilerlemeleri, profil bilgisi ve doğru alt aksiyonlar görünüyor.
- Cihaz kullanıcı tarafından da kontrol edildiğinden, farklı kullanıcıyı gösteren ikinci kare yalnız başına otomatik 5 saniye geçişinin kanıtı sayılmaz. İkinci süreli geçiş koşusuna başlanırken Inspector runtime bağlantısı kapanmıştı; bu ek koşu tamamlanmadı.
- Canlı owner viewers GET başarılı, başkasının viewers GET isteği **403**; gerçek DM conversations GET başarılı. Probe beğeni, DM veya Story yayını göndermedi.
- Cihazın mevcut export dizinindeki gerçek MP4 native oynatıcıyla açıldı: süre **32,533 s**, oynatma saati **0,871 s** ilerledi; duraklatma sonrası **0,871070375 s** sabit kaldı. Viewer oranı gerçek duration üzerinden hesaplandı. Bu **yerel MP4 oynatma kontrolüdür; canlı video Story'nin Viewer'daki uçtan uca testi değildir**.
- Kanıt: [native video ve erişim raporu](../../artifacts/qa/stories-phase08/native-video-and-access.json), [fotoğraf capture kaydı](../../artifacts/qa/stories-phase08/device/report.json). Scriptler: `scripts/qa/stories-viewer-device-smoke.cjs`, `scripts/qa/stories-viewer-native-video-smoke.cjs`.

## Açık kabul sınırları

Kullanıcı **“DM ve beğeni testini ben yapacağım”** dedi; canlı gönderim/değiştirme kabulü bekliyor. Canlı listede video Story yoktu. Gerçek video Story ile yükleme/buffering/otomatik bitiş, fiziksel basılı tutma/aşağı kaydırma, arka plan dönüşü ve ikinci hesapla özel/yakın arkadaş görünürlüğü fiziksel kabul bekliyor. Bu senaryolar tamamlanmış gösterilmez.

Canlı listede bazı yeni Story'lerin `created_at` / `expires_at` farkı **3 saat** olarak gözlendi (ör. ID 109: `2026-11-05T13:10:50Z` → `2026-11-05T16:10:50Z`). Viewer bu süreyi uzatmaz. Yerel backend 24 saat testleri geçse de canlı backend'in 24 saat yaşam süresi bu kanıtla doğrulanmış değildir; mevcut kayıtlar değiştirilmedi.
