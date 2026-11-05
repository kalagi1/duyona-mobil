# Stories Phase 06.1 — export düzeltmeleri ve fiziksel kabul

2026-11-05 · Baz/yedek commit `077bc20` · Dal `codex/stories-v1-phase061-export-fixes`.

Mevcut kamera, galeri ve editör yeniden yazılmadı. Backend/veritabanı değişmedi; orijinaller korunuyor. Phase 07 başlatılmadı.

## Düzeltilen hatalar

**Kaydet:** kurulu iOS view-shot sürümü `/var/.../ReactNative/….png` biçiminde çıplak dosya yolu döndürüyor. Native encoder yalnızca `file://` URL kabul ediyordu. Önceki native fixture testleri zaten URL verdiği için bu entegrasyon hatasını yakalamıyordu. JS exporter artık sadece native plana geçerken yolu URL-encode ediyor; geçici dosyanın temizliği için kütüphanenin beklediği orijinal yolu saklıyor. Boşluk/# içeren yol regresyon testi eklendi. iPhone'da gerçek editör Kaydet işlemleriyle doğrulandı.

**iOS sürümü ve renk:** uygulamanın deployment target'ı 16.4. Önceki iOS 18 guard'ı H.264 veya ses kısıtı değildi: `AVVideoTransferFunction_IEC_sRGB` sabiti iOS 18'de eklenmişti. Yeni yol sRGB piksellerin renk uzayı/transfer/primaries bilgisini giriş CVPixelBuffer'ına ekliyor; encoder standart Rec.709 H.264 üretiyor. Kullanılan CoreVideo sRGB transfer sabiti iOS 11'den beri mevcut; iOS 18-only sabit ve guard kaldırıldı. SDK header incelemesi, `arm64-apple-ios16.4` typecheck ve tam cihaz derlemesi geçti. **iOS 16/17 cihaz runtime testi henüz yapılmadı**; release öncesi bu iki sürümde aynı renk/ses/kayıt matrisi çalıştırılmalı.

Yalnızca çıkış etiketini Rec.709 yapmak veya pikselleri etiketsiz dönüştürmek yeterli olmadı: deneme videosunda RGB farkı yaklaşık 13.11/255 idi. Doğru giriş etiketleriyle iPhone çıktısında aynı bölge farkı 0.0447/255 oldu. Çıktının transfer/primaries/matrix etiketleri ffprobe ile `bt709` doğrulandı. JPEG görüntü yakalama ve paylaşılan metin/sticker/çizim renderer'ı korundu.

**Dört güvenlik testi:** `tests/account-security.test.cjs` ekran fonksiyonunu doğrudan çağırırken useState/useRef/useEffect'i taklit ediyor, yeni useCallback çağrısını gerçek React dispatcher'ına bırakıyordu. Dispatcher bulunmadığı için dört test iş kurallarına ulaşamadan düşüyordu. Yalnızca bu testin hook düzeneğine `useCallback` eklendi; hesap ekranı/API/oturum kodu değiştirilmedi. 4/4 test ve genel 277/277 test geçti. Mevcut, commit edilmemiş test dosyasının diğer assertion'ları korundu.

## Gerçek iPhone 13 sonuçları

Cihaz iOS 26.6.2. Kullanıcı fiziksel Kaydet düğmesine bastı; ajan çıktı manifestlerini, dosyaları ve Photos kopyalarını okudu. Native API testleri bu UI denemelerinden ayrı tutuldu.

| Editör işlemi | Gerçek sonuç |
|---|---|
| Fotoğraf | 1080×1920 JPEG, 451917 byte; Photos `IMG_4058.JPG`; export ve Photos MD5 eşit |
| 6 fotoğraflı kolaj | Tek 1080×1920 JPEG, 642077 byte; Photos `IMG_4060.JPG`; MD5 eşit; kullanıcı “kolaj kaydedildi” dedi |
| Sessiz video | H.264 MP4, 32.533333 s, 12905770 byte; ses izi yok (scene muted=true); Photos `IMG_4061.MP4`, MD5 eşit |
| Sesli video | H.264/AAC MP4, 32.533333 s, 21387284 byte; Photos `IMG_4062.MP4`, MD5 eşit; kullanıcı “sesli kaydetti” dedi |
| Ses/görüntü senkronu | Kaynak ve çıktı video start=0, audio start=0. Ses süreleri kaynak 32.533000 s / çıktı 32.533016 s. 0, 12 ve 24. saniyelerdeki 5 s ses pencerelerinde 16 kHz mono korelasyon gecikmesi 0 örnek / 0 ms; korelasyon >0.9995 |
| Sürükleme/zoom/döndürme | Fiziksel oturumda background transform merkez/1×/0'dan x=0.50435,y=0.49460,scale=1.28512,rotation=0.02900 rad oldu; revision 12→18. Bu değerlerin gerçek MP4'e işlenmesi bağımsız affine kaynak-kare karşılaştırmasıyla doğrulandı |
| Aşağı sürükleyerek silme + Geri Al | Kullanıcı fiziksel ✨ sticker denemesi için “Silindi ve Geri Al ile geldi” dedi |
| GIF export | Kontrollü hareketli yerel GIF, gerçek iPhone MP4'ünde kırmızı ve mavi kareleri korudu; sabit görsele dönüşmedi. Canlı GIPHY araması testi değildir |

Bu sahnelerde Georgia metin, emoji, mention/konum/link sticker'ları, çizgi/silgi boşluğu ve konumlandırma korundu. Fotoğraf/kolaj karşılaştırması Xcode'dan alınan gerçek 1170×2532 ekranın sahne bölgesini `(0,58)-(1170,2138)` kırpıp 1080×1920'ye getirerek yapıldı. Araç çubukları, dev menü balonu ve yalnızca UI'ya ait gölgelendirme/template düğmeleri ölçümden çıkarıldı. JPEG/MP4 kayıplı kodlama olduğundan dosyalar piksel düzeyinde kayıpsız değildir.

| Görsel ölçüm | Ortalama mutlak RGB farkı (0–255) | %95 fark |
|---|---:|---:|
| Fotoğraf önizleme ↔ JPEG | 1.395 | 4 |
| Kolaj önizleme ↔ JPEG | 2.841 | 8 |
| Gerçek video 0.1 s kaynak karesine kayıtlı transform ↔ MP4 karesi; overlay dışı alan | 0.1284 | 1 |

Sabit katmanlar video karesinde ayrıca görsel olarak incelendi. Sayısal video ölçümü katman içermeyen bölgeleri karşılaştırır; tüm frame/renk/font/GIF kombinasyonlarının eksiksiz sertifikasyonu değildir. GIF API anahtarı olmadığından gerçek sağlayıcıdan GIF seçimi ve bunun tam UI export'u tamamlandı sayılmaz.

## Testler ve örnekler

- `npm run test:stories`: **63/63**; yol dönüştürme, capture hatasında Photos'a gitmeme, izin hatasında hazır dosyayla tekrar deneme, revision değişince yeniden render, çift dokunma ve arka plan iptali dahil.
- `npm run typecheck:stories`, `npm run lint:stories`: geçti.
- `node --test tests/*.test.cjs tests/*.test.mjs`: **277/277**.
- iOS Metro/Hermes export, Xcode Debug build ve iPhone kurulumu: geçti.
- Fiziksel native smoke: JPEG/sesli/sessiz/rotated/GIF MP4; süre/codec/boyut/iptal/byte sınırı ve orijinal MD5 kontrolleri geçti.
- `scripts/qa/stories-export-path-device-smoke.cjs`: çıplak snapshot yolu ile gerçek JS exporter→native encoder→Photos zinciri geçti. PNG fixture kullanır; düğme dokunuşu testi gibi sunulmaz. Test kendi JPEG'ini Fotoğraflar'a ekler.
- [Sayısal sonuçlar](stories-phase061-export-fixes.results.json)
- [Sentetik native video](stories-phase061-samples/video.mp4), [GIF animasyonlu MP4](stories-phase061-samples/gif.mp4), [döndürülmüş sessiz MP4](stories-phase061-samples/rotated.mp4).

Özel kullanıcı medyaları Git'e eklenmedi; gerçek editör örnekleri yerel dosyalardır:

- `/tmp/duyona-stories-phase061/iphone13-editor-photo.jpg`
- `/tmp/duyona-stories-phase061/iphone13-editor-collage.jpg`
- `/tmp/duyona-stories-phase061/iphone13-editor-video-audio.mp4`
- `/tmp/duyona-stories-phase061/photo-visual-comparison.png`
- `/tmp/duyona-stories-phase061/iphone13-photo-editor-screen.png`
- `/tmp/duyona-stories-phase061/iphone13-collage-editor-screen.png`

## Android: eksik ve uygulanacak işler

Yerel Expo modülünün config'i yalnızca `apple`; Kotlin encoder veya Android gallery-save adapter'ı yok. Dolayısıyla Android export hâlâ kullanılamıyor ve mevcut açık hata korunuyor.

1. Aynı `exportAsync/cancel/inspectAsync/saveToLibraryAsync/progress` sözleşmesini Kotlin Expo modülünde uygula; JS composition/segmentation ve RN snapshot renderer'ını paylaş. Metin/sticker için ikinci bir Canvas yazı renderer'ı oluşturma.
2. Statik PNG segmentlerini Bitmap/Canvas ile JPEG'e birleştir. Video için mevcut expo-video'nun kullandığı **Media3 1.9.0** ailesiyle uyumlu `media3-transformer`/effect native Gradle modüllerini değerlendir; ayrı FFmpeg/npm render sistemi ekleme. `OverlayEffect` ile timestamp'li bitmap katmanları, crop/rotation, H.264/AAC ve ses zamanları uygulanmalı. Native bağımlılık sürümleri mevcut ExoPlayer ile birlikte sabitlenmeli.
3. GIF'leri kare gecikmesine göre çözerek zaman bazlı overlay sağla; mevcut expo-image/Glide GIF altyapısının offline frame erişimini değerlendir. Desteklenmeyen dosyada açık hata ver; ilk kareyi başarılı export diye kaydetme.
4. MediaStore'a `IS_PENDING` akışıyla gerçek JPEG/MP4 kaydı, Android sürümüne uygun izinler, iptalde yalnızca üretilen geçicileri temizleme ve başarısız kayıtta retry uygulanmalı.
5. Fiziksel Android'de 9:16 gerçek decode, sRGB/Rec.709, yön bilgisi, VFR/ses senkronu, GIF kareleri, düşük bellek, limited permission/MediaStore ve codec cihaz farkları doğrulanmalı. Bu fazda Android kodu veya bağımlılığı eklenmedi.

## Açık kalan sınırlar

- `EXPO_PUBLIC_GIPHY_API_KEY` yok; gerçek GIF araması tamamlanmış gösterilmiyor. Mevcut açık eksik-anahtar mesajı korunuyor.
- iOS 16/17 çalışma zamanı ve Android export testleri yok. iOS 18 engeli koddan kaldırıldı; eski sürüm release kabulü ayrıca gerekli.
- Tüm beş font, HDR/P3 kaynaklar, çok sayıda GIF, izin reddi ve düşük depolama/bellek için ayrı fiziksel cihaz matrisi gerekir. Buradaki sonuçlar belirtilen gerçek sahneler ve fixture'larla sınırlıdır.

Kaynaklar: [Apple sRGB AVFoundation sabiti](https://developer.apple.com/documentation/avfoundation/avvideotransferfunction_iec_srgb), [CoreVideo transfer bilgileri](https://developer.apple.com/documentation/corevideo/image-buffer-transfer-function-constants), [renk bilgisi etiketleme](https://developer.apple.com/documentation/avfoundation/tagging-media-with-video-color-information), [Android Media3 Transformer](https://developer.android.com/media/media3/transformer), [overlay/iptal örnekleri](https://developer.android.com/media/implement/editing-app).
