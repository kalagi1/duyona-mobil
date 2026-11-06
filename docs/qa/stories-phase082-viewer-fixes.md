# Duyona Stories — Phase 08.2

5 Kasım 2026. Phase 09'a geçilmedi. Kod ve backend dağıtım paketi hazır; kullanıcı canlı backend kurulumunu sonraya bıraktı. Canlı etiket ve mevcut Story hedef kitlesi kabulü tamamlanmış değildir.

## Düzeltmeler

- Sağ üst üç nokta, koyu ve kompakt bottom sheet. Kendi Story'sinde Sil / Kaydet / Paylaşım Ayarları; diğerinde Şikâyet Et / Profili gör. Menü ve silme onayı açıkken ilerleme durur.
- Silme iki aşamalıdır. İlk Sil yalnız onayı açar; ikinci Sil gerçek DELETE gönderir. UI ve backend yalnız sahibine izin verir. İstek öncesi güncel hesap doğrulanır. Yanıt kaybı, medya endpoint'inin 404 vermesiyle uzlaştırılır; feed'den süre dolarak kaybolma silinmiş sayılmaz. Başarıda ortak hesap feed cache'i güncellenir, boş halkalar ana sayfa/profilden kalkar; Viewer sıradaki Story'ye, son öğede çıkışa gider. Yayın receipt'i silinen Story'yi yeniden oluşturamaz.
- Kaydet mevcut yetkili medya endpoint'inden gerçek dosyayı indirir, native decoder ile doğrular ve Phase 06'nın add-only Photos kaydını kullanır. Ekran görüntüsü kaydetmez. Eski PNG görseller JPEG'e normalize edilebilir. Hesap değişimi, hatalı HTTP yanıtı, boş/aşırı büyük dosya ve decode hatası Photos'a ulaşmaz. Android'de uygulanmamış Kaydet seçeneği gösterilmez.
- Şikâyet neden seçildikten sonra gerçek API'ye gönderilir. Yeni backend yalnız görünür aktif ve başkasına ait Story'lerde kabul eder. Mevcut Story'nin public/close_friends seçimi yeni endpoint ile yalnız sahibince değiştirilebilir; süre yeniden başlamaz. Capability yoksa bu seçimler gösterilmez; mevcut yakın arkadaş listesi ve hesap gizliliği ekranlarına çalışan bağlantılar bulunur.
- Mention/konum/bağlantı için version=1 interactions verisi artık yayın isteğine eklenir, DB'de saklanır, feed ile geri döner. Backend hedef kimliklerini, koordinatları, boyut/dönüşü ve HTTP(S) URL'leri doğrular; hedefler idempotency hash'ine katılır. Eski JPEG/MP4 piksellerinden hedef tahmin edilmez.
- Viewer baked sticker üstünde dönüş/ölçek/konumla eşleşen şeffaf dokunma alanları kullanır. Mention mevcut `/appointment/detail?id=...` profilini, konum doğru koordinatlarla haritayı, bağlantı doğrulanan URL'yi açar. Kısa sticker dokunuşu Story değiştirmez; uzun basma duraklatır ve hedefi açmaz. Dikey hareket parent tarafından alınarak sticker üzerinde de aşağı sürükleme ile kapatma korunur.
- Kaybolmuş Story kimliği başka Story'ye sessizce yönlenmez. Kapatma yarışlarında iki kez geri gidilmesi engellenir. Geçici liste yenileme hatasında konum/süre korunup medya duraklatılır. Video bitişi duraklatmaya denk gelirse devamdan sonra ilerler. Profil açılırken sayaç durur; geri dönünce aynı sahne korunur.
- Kamera, editörün export renderer'ı ve paylaşım kuyruğu korunur. Etkileşimli metadata desteklenmeyen sunucuya sessizce görsel olarak gönderilmez; ilgili paylaşımda açık backend güncellemesi mesajı gösterilir. Normal JPEG/MP4 akışı devam eder. Android paylaşımı açılmadı.

## Testler

- Story: **119 test başarılı**. Silme onayı/iptal, yabancı hesap ve hesap değişimi, belirsiz DELETE, expiry ile deletion ayrımı, ortak cache, gerçek rapor/ayar receipt'leri, Kaydet download/decode/Photos sırası, hatalı medya, metadata ve hedef doğrulaması, desteklenmeyen backend'e paylaşım engeli dahil.
- Uygulama regresyonu: **277 test başarılı**.
- Story TypeScript ve ESLint: başarılı. iOS Expo bundle: başarılı (`/tmp/duyona-phase082-ios-export`).
- Yerel Story backend: **20 test / 191 assertion başarılı**; SQLite :memory: ve izole test depolaması. Metadata round trip/hash conflict, geçersiz hedeflerin reddi, owner-only audience/delete, expiry korunması, silme sonrası medya/feed/receipt ve şikâyet gizliliği dahil.
- Tüm yerel backend: **124 test / 1.968 assertion başarılı** (`memory_limit=512M`). İlk 128 MB koşusu mevcut büyük base64 yorum testi sırasında bellek sınırına ulaştı; 512 MB koşusu temiz geçti.
- Dağıtım Bash/PHP sözdizimi, paket SHA256 ve payload'ın son backend kaynaklarıyla eşleşmesi kontrol edildi. Canlı deployment yapılmadı.

## iPhone kontrolü ve sınırlar

Gerçek iPhone 13 development oturumunda canlı feed/capability okundu. Gerçek Story ID 114 üzerinde menü, silme onayının açılması ve Vazgeç/Kapat dönüşü mevcut render callback'leriyle çalıştırıldı: [native callback sonucu](../../artifacts/qa/stories-phase082/device-final/sheet-report.json). Bu fiziksel parmak hareketi testi değildir. Kullanıcı **“Silme testini menüden ben yapacağım”** dedi; probe DELETE göndermedi. Önceki DM/beğeni canlı testi tercihi de kullanıcıda kaldı.

Görseller incelendi: captureScreen Modal penceresini dışarıda bıraktı; captureRef ise siyah görüntü üretti. Bu dosyalar görsel kabul kanıtı sayılmadı: [inceleme](../../artifacts/qa/stories-phase082/visual-review.json). Fiziksel hareket ergonomisi, Photos kaydı ve gerçek silme sonrası kullanıcı kabulü bekliyor. Önceki 08 fazının görüntüleri yeni menünün kabul kanıtı değildir.

Canlı capability'de interactions_version / audience_update yok. Kullanıcı **“Kurulumu daha sonra yapacağım”** dedi. Etiketlerin gerçek yayın → Viewer → profil/harita/URL uçtan uca testi ve mevcut Story hedef kitlesi değişimi, backend kurulumu ve yeni metadata içeren paylaşım sonrasında doğrulanmalıdır. Eski kayıtlarda metadata yoksa etiketleri tıklanabilir gösterilmez.

Son canlı okumada 111, 113 ve video 114'ün created_at/expires_at farkı **24 saat**, 112'nin farkı **3 saat** idi. Önceki okumada 109/110 da 24 saatti; daha sonraki feed'de yoktular. Mevcut kayıtlar bu çalışma tarafından onarılmadı veya silinmedi. Paket expiry şema düzeltmesini eksikse uygular; eski kısa süreli kayıtları topluca değiştirmez.

## Canlıya alınacak paket

[Backend ZIP](../../artifacts/releases/story-viewer-082-2026-11-05.zip) · [Kurulum](../../artifacts/releases/story-viewer-082-2026-11-05/KURULUM.md)

Yalnız Story kodu, bir route ve hedef migrations içerir. Beklenmeyen sunucu dosyasında STOP verir; değişen dosyaları/şemayı özel dizine yedekler. Kullanıcı verilerini silmez. Kurulumdan sonra `interactions_version=1`, `audience_update=true` ve yeni etiketli gerçek paylaşım kontrol edilmelidir.
