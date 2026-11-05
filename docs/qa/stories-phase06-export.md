# Stories Phase 06 — medya export

Tarih: 2026-11-05. Baz/yedek: `89cb210` (Phase 05). Dal: `codex/stories-v1-phase06-export`.

Uygulama geliştirildi ve iPhone 13 development sürümüne kuruldu. **Fazın fiziksel kabulü henüz tamamlanmadı:** native motor ve Fotoğraflar kaydı doğrulandı; editörün Kaydet düğmesinden başlayan tam akış, kolaj çıktısı ve fiziksel hareketler kullanıcı denemesini bekliyor. Bu rapor onları başarılı saymaz. Phase 07 başlatılmadı.

## Uygulama

- Fotoğraf/kolaj: gerçek 1080×1920 JPEG. Video veya GIF içeren sahne: H.264 MP4, kaynakta ses varsa ve sessize alınmamışsa AAC.
- Mevcut `ObjectContent`, `ObjectFrame`, `Drawing`, font haritası ve crop/kolaj geometrisi görüntü yakalamada paylaşılır. Ayrı metin/emoji/çizim motoru yoktur. Araç çubukları, seçim çerçevesi ve editörün yuvarlak köşeleri çıktıya girmez.
- Z sırası için GIF'lerin arasındaki statik katmanlar şeffaf PNG olarak yakalanır. iOS view-shot boyutlarının point birimini PixelRatio ile düzeltir. PNG'ler native tarafta 1080×1920 olarak doğrulanır; eksik görsel yüklemesinde export durur.
- Yeni küçük yerel Expo modülü, sistem AVFoundation/CoreImage/ImageIO/Photos API'lerini kullanır. Mevcut expo-video oynatma içindir; video düzenlemelerini MP4'e işleyen hazır bir export motoru bulunmadı. npm bağımlılığı eklenmedi.
- Video kareleri ve ses örnekleri kaynak presentation timestamp'lerini korur. Track orientation, crop, ölçek, konum ve dönüşüm uygulanır. sRGB görüntü verisi sRGB transfer etiketiyle kodlanır.
- GIF kareleri gerçek zamanlarına göre çözülür; animasyon sessizce düzleştirilmez. En fazla 6 GIF, GIF başına 4M ve toplam 8M piksel sınırı vardır. Fotoğraf+GIF çıktısı en az 3 saniye veya en uzun GIF döngüsü kadar sürer; video süresi korunur.
- Kaydet: ilerleme, export iptali, hata/tekrar deneme; başarı yalnızca Photos kaydı tamamlanınca gösterilir. Photos'un atomik kayıt aşamasında iptal düğmesi gösterilmez. Arka plana geçiş render işlemini iptal eder.
- Orijinaller kopyalanır/okunur; export onları değiştirmez. Sonuçlar `Documents/duyona-stories-v1/exports/` altında tutulur. UI export'u ayrıca composition/revision içeren JSON yan dosyası kaydeder. Başarılı çıktılar otomatik silinmez.
- Development güncellemesiyle iOS veri konteyneri değişince aynı oturuma ait kaynak/GIF yolları okuma sırasında yeni Documents yoluna bağlanır. Manifest/orijinal dosya değiştirilmez; traversal reddedilir.

## Doğrulama

| Kontrol | Sonuç |
|---|---|
| Story testleri | 59/59 geçti |
| Story TypeScript ve ESLint | Geçti |
| iOS Metro/Hermes export | Geçti |
| Xcode Debug cihaz derlemesi ve kurulum | Geçti; iPhone 13 / iOS 26.6.2 |
| Genel uygulama testleri | 277 test: 273 geçti, 4 başarısız |
| Fiziksel native JPEG / sesli MP4 / döndürülmüş sessiz MP4 / GIF MP4 | Gerçek dosyalar üretildi, tekrar çözüldü; tümü 1080×1920 |
| Kaynak ses/görüntü süreleri | Test videosu 3000 ms; iki iz de 0 ms başlangıç; AAC mevcut |
| GIF animasyonu | 0.1 s merkez RGB (255,0,0), 1/3 s (1,0,255); hareketli çıktı doğrulandı |
| Photos kaydı | JPEG ve iki MP4 kaydedildi, Asset metadata ile geri okundu: IMG_4055–4057 |
| İptal | EXPORT_CANCELLED; kısmi çıktı/cover ve AVFoundation staging dosyası en fazla 2 saniyelik kontrol penceresinde temizlendi |
| Dosya sınırı / kaynak bütünlüğü | Gerçek byte sınırı reddi; altı kaynak dosyanın MD5 değerleri değişmedi |
| Editör ekranı | Mevcut fotoğraf, metin, emoji, sticker ve çizimler iPhone'da açıldı; ekran görüntüsü alındı |
| Tam UI export / kolaj / fiziksel dokunma hareketleri | **Doğrulanmadı; kullanıcı testi bekliyor** |

Genel testlerdeki dört hata `tests/account-security.test.cjs` içindedir: test React mock'unda `useCallback` bulunmuyor. İlgili hesap ekranı/testi başka çalışma kapsamındadır; bu fazda değiştirilmedi. Backend, veritabanı, kamera ve galeri koduna müdahale edilmedi.

Native örnekler **sentetik test medyalarıdır**; editörden yakalanmış kullanıcı Story'leri gibi sunulmaz. Paylaşılan render bileşenleri ve JS export sözleşmeleri test edildi fakat tüm font/emoji/sticker/crop kombinasyonlarının önizleme–çıktı görsel eşitliği fiziksel cihazda henüz kabul edilmedi. Mac'te Apple decode ile renk farkı örnek piksellerde 1–3 RGB; 90° döndürülmüş kaynak/crop kıyaslamasında ortalama mutlak RGB farkı 0.691 bulundu. Bu karşılaştırma fiziksel UI kabulünün yerine geçmez.

## Örnekler ve tekrar çalıştırma

- [Native cihaz raporu](stories-phase06-export.native.json)
- [iPhone JPEG](stories-phase06-samples/photo.jpg)
- [iPhone sesli MP4](stories-phase06-samples/video.mp4)
- [iPhone GIF animasyonlu MP4](stories-phase06-samples/gif.mp4)
- [Döndürülmüş sessiz MP4](stories-phase06-samples/rotated.mp4)
- [GIF kare 1](stories-phase06-samples/gif-frame1.png), [kare 2](stories-phase06-samples/gif-frame2.png)
- Gerçek editör ekranı: `/tmp/duyona-stories-phase06/iphone13-editor.png` (özel kullanıcı medyası; Git'e eklenmedi).

`npm run test:stories`, `npm run typecheck:stories`, `npm run lint:stories`.

Native smoke için güncel development client ve Metro açık olmalı. `scripts/qa/fixtures/stories-export/` içeriğini appDataContainer `Documents/story-export-qa/` yoluna `xcrun devicectl device copy to` ile kopyala; sonra `node scripts/qa/stories-export-device-smoke.cjs` çalıştır. Script fiziksel iPhone ister, UI dokunuşu üretmez, galeriyi veya backend'i değiştirmez; kendi export örneklerini üretir. Yukarıdaki Photos kaydı ayrıca native save API ile yapılmış ve Asset metadata ile doğrulanmıştır.

## Sınırlar ve kalan kabul

- GIPHY API anahtarı yok. **Gerçek GIF araması doğrulanmadı/tamamlandı sayılmıyor.** Yerel kontrollü GIF'in animasyonlu export'u doğrulandı. Duyona'ya ait anahtar `EXPO_PUBLIC_GIPHY_API_KEY` olarak yerel env'e eklenip Metro yeniden başlatılmalı; anahtarı Git'e koyma.
- Native encoder bu fazda iOS için uygulanmıştır. Renkleri doğru koruyan video kodlama iOS 18+ ister; daha eski sistemde açık hata verir. Android export/Expo Go desteklenmiyor, açık hata verir.
- Kaynak backend doğrulamasındaki 30 MiB, H.264/AAC ve 4,194,304 piksel sınırları esas alındı. Canlı `/stories/publishing-capabilities` GET isteği 405 döndü; canlı yayın sözleşmesi doğrulanmış değildir. Upload/paylaşım yapılmadı.
- Kaydet düğmesinden fotoğraf, video ve kolaj export'u; Photos'ta önizlemeyle karşılaştırma; sürükle/pinch/döndür/aşağı bırak-sil/geri al; izin reddi ve düşük bellek senaryoları hâlâ fiziksel kabul gerektiriyor. Kullanıcıdan dokunma denemesi istendi; sonuç gelmedi.

AVFoundation iptal/temporary davranışı için [Apple cancelWriting](https://developer.apple.com/documentation/avfoundation/avassetwriter/cancelwriting()) ve [temporary files](https://developer.apple.com/documentation/avfoundation/avassetwriter/directoryfortemporaryfiles) esas alındı. Cihazda staging unlink işlemi Promise reddinden kısa süre sonra tamamlandığı için smoke testi hemen dizin eşitliği yerine sınırlı bekleme kullanır.
