# Stories Phase 10.1 — editör UX, 5 Kasım 2026

Phase 10.1 uygulaması hazır; canlı metin içi mention paylaşımı backend paketinin kurulmasını bekliyor. Sonraki faza geçilmedi. GIF ekleme/arama arayüzü, kullanıcının son kararı doğrultusunda geri getirilmedi. Önceden kaydedilmiş GIF katmanlarının okunması ve export uyumluluğu korundu; GIPHY araması tamamlandı diye sunulmuyor.

## Değişiklikler

- Sahne üzerindeki tam ekran metin aracı: beş font, renk, boyut, hizalama, arka plan ve Enter ile yeni satır. Metin başı/sonu boşlukları korunuyor. iOS'ta her tuşta seçim zorlaması kaldırıldı; aynı native font/genişlik ile metin yüksekliği ölçülerek satır kesilmesi düzeltildi.
- `@` anında kişi alanını açıyor; yazıldığında gerçek `/users/search` sorgusu, 180 ms gecikme, iptal edilebilir eski istekler, avatar/handle, hata ve tekrar deneme. Boş `@` henüz rastgele kullanıcı önermiyor. Bir metinde sekiz gerçek ID bağlantısı, satır sonu ve UTF-16 emoji konumları destekleniyor.
- Yeni metin/sticker toplamı 20 ile sınırlı. Her nesne ayrı kimliğini, görünümünü ve dönüşümünü koruyor. Eski taslaklar sırf bu yeni limit nedeniyle silinmiyor. Silme/geri al/yeniden yap korunuyor.
- Arka plan ve kolaj hücrelerinde yalnız iki parmak dönüşüm yapıyor; tek parmak hareketi medyayı değiştirmiyor. İki parmaktan bire düşünce dönüşüm duruyor. Metin/sticker responder'ı kendi nesnesini yönetiyor.
- Metin mention'ları taslakta ve yayın etkileşim JSON'unda saklanıyor. Editör, JPEG/MP4 snapshot ve Viewer dokunma alanları aynı `ObjectContent` metin düzenini kullanıyor. Viewer bağlantıları kullanıcı adından profil tahmin etmiyor; kayıtlı kullanıcı ID'sini açıyor.
- Backend eklemesi mevcut interactions alanını kullanıyor; migration/veri silme yok. `text_mentions_version: 1` bulunmadan yeni metin etiketleri paylaşılmıyor. Mevcut normal medya/sticker paylaşım protokolü korunuyor.

## Kontroller ve kanıtlar

- Story otomatik testleri: 148/148; son çıktı `artifacts/qa/stories-phase101/stories-tests.log`.
- Uygulama testleri: 288/288. Backend: 126/126, 1.988 assertion; SQLite bellek veritabanı, canlı kayıt değişikliği yok. Story TypeScript ve ESLint temiz.
- Backend testleri gerçek JPEG yükleme, çoklu metin mention yayın/akış okuma, idempotent tekrar, bozuk offset, geçersiz kullanıcı, çakışan aralık ve geçersiz font reddini kapsıyor.
- Hareket testleri tek parmak arka plan/kolaj kilidi, pinch/dönüş birleşimi, parmak sayısı değişmesi, silme/geri alma ve bağımsız Viewer ID hedeflerini kapsıyor.
- Fiziksel iPhone 13 üzerinde geliştirme inspector'ı ile gerçek UI callback'leri çalıştırıldı: gerçek kullanıcı arama, iki ayrı mention, dört satır metin, taslak tekrar okuma, üç bağımsız sticker ve geri alma. Bunlar fiziksel parmak/klavye kabul testi değildir.
- Aynı cihazda gerçek native 1080×1920 JPEG ve H.264/AAC MP4 üretildi. Son örnekte JPEG 178 ms, üç saniyelik MP4 883 ms; tek örnek ölçümüdür. MP4 ses ve görüntü başlangıçları 0, süreleri 3 saniye. Orijinal sentetik kaynak hash'i değişmedi. Fotoğraflar'a yeni kayıt veya canlı yayın yapılmadı.
- Görsel kontrol: native editör ekranı normalize edildiğinde merkez metnin sınırlayıcı kutusu JPEG'de aynı: `[294,837,785,1097]`, dört kenarda fark 0 piksel. Bu ölçüm tüm piksellerin birebir aynı olduğu iddiası değildir; JPEG/video sıkıştırması ve kenar yumuşatması farklıdır. MP4 karesi de metin/sticker yerleşimi için gözle incelendi.
- Ekranlar ve dosyalar: `artifacts/qa/stories-phase101/device/` içindeki `text-editor.png`, `mention-search.png`, `editor-photo.png`, `photo.jpg`, `video.mp4`, `report.json`. Görüntüler uygulama penceresinin native yakalamasıdır; iOS klavyesinin ayrı penceresini içermiyor.

## Phase 10 performans çalışması ve kapsam sınırı

- Story feed'in her hook için saniyelik zamanlayıcısı kaldırıldı; en yakın gerçek sona erme sınırına tek timer kurulur. Arka planda/odak dışında polling durur. Uygulamaya dönüldüğünde saat ve veri yenilenir. Sunucu saat farkı ve 24 saat üst sınırı korunur.
- Sentetik 100 grup × 10 Story / 10 dakika örneğinde eski 600 periyodik callback yerine sona erme olmadığı için 0 expiry callback. Node'da 600 filtre 110,68 ms; yeni başlangıç filtresi + planlama 0,49 ms. Ağ yenilemeleri/React render'ı hariçtir; cihaz FPS artışı veya üretim hızlanma yüzdesi değildir. Ham veri `feed-timer-comparison.json`.
- Galeri küçük resimleri için bellek cache'i ve erken boyutlandırma; kamera başlatma/izin bekleme göstergeleri; editör videosunda arka plan oynatma ve bırakılmış player'a erişim koruması eklendi.
- Phase 09 arşiv/öne çıkanlar tamamlandığı doğrulanamadı; diğer aktif çalışmanın kapsamı. Bu nedenle bütün Phase 10 için final kabul verilmiyor.
- Gerçek parmakla sürükleme, iki parmak zoom/döndürme, silme; farklı iPhone boyutları; uzun süreli bellek/FPS testi; canlı yeni metin mention'ına dokunarak profil açma henüz fiziksel kabulden geçmedi. Backend güncellemesinden sonra sonuncusu ayrıca denenmeli.
- Projenin native alt sınırı iOS 16.4; 16.0–16.3 desteklenmiyor. Erişilebilir iOS 16/17 cihazı olmadığı için bu sürümlerde kabul testi yapılmadı. Android native export mevcut değil; paylaşım kapısı korunuyor. Android'de aynı sahne çıktısının MediaCodec/MediaMuxer ile video/ses, hareketli katmanlar, iptal/ilerleme ve MediaStore kaydı uygulanıp cihazda doğrulanmadan paylaşım açılmamalı.

## Canlı backend paketi

`artifacts/releases/story-text-mentions-2026-11-05.zip` yalnız StoryInteractions ve StoryPublishingController değişikliklerini içerir. SHA-256, PHP syntax ve ZIP bütünlüğü kontrol edildi; kurucu bash syntax kontrolü geçti. Kurulum canlı dosya hash'i beklenen sürüm değilse durur; diğer sohbetin yeni backend değişikliklerinin üzerine körlemesine yazmaz. Kurulum yönergeleri paket içindeki `KURULUM.md` dosyasındadır. Sunucuya kurulmadı.
