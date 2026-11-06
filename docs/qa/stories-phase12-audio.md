# Duyona Stories — Phase 12: Müzik ve ses

5 Kasım 2026. Phase 12 kodu ve otomatik doğrulama kapsamı. Fiziksel cihaz kabulü kullanıcıya bırakıldı; Phase 13 kapsamında çalışma yapılmadı. Çalışma alanındaki mevcut/eşzamanlı filtre ve etkileşimli sticker değişiklikleri korundu, ses saatinin filtreli video yolu ile entegrasyonu sağlandı.

## Eklenen davranış

- Editörün sağ araç çubuğunda Müzik ve ses aracı. iOS Files belge seçicisiyle yalnızca seçilen dosyaya erişilir; mikrofon veya tüm müzik arşivi izni istenmez.
- MP3, M4A, AAC, WAV, AIFF/AIF ve CAF uzantıları kabul edilir; dosya native decoder ile ayrıca doğrulanır. Sınırlar: 50 MB, 1 saniye–10 dakika kaynak; Story için 1–60 saniye müzik bölümü.
- İçe aktarılan parçalar taslağa ait özel klasöre kopyalanır. Dosya adı yerine varsa gerçek başlık/sanatçı metadata’sı kullanılır; kullanıcı düzenleyebilir. Arama yalnızca bu taslakta içe aktarılan parçaları başlık/sanatçı ile filtreler. Cihazdaki tüm şarkıları veya çevrim içi bir kataloğu aradığı iddia edilmez.
- Dalga formu dosyanın PCM örneklerinden 80 tepe değeri olarak hesaplanır. Başlangıç/bitiş dalga formunda sürüklenerek veya 0,5 saniye adımlarıyla seçilir; sahte animasyon/veri kullanılmaz.
- Beyaz, şeffaf, Duyona `#B55239` ve koyu müzik sticker’ı. Mevcut tek/çift dokunma, sürükleme, çöp alanı, iki parmakla büyütme ve döndürme davranışları kullanılır. Sticker’ı silmek yalnızca görsel kartı kaldırır; sesi kaldırmak için ses aracındaki “Müziği kaldır” kullanılır.
- Video orijinal sesi ve müzik ayrı 0–100 seviyelerindedir. Orijinal video sesi ayrıca araç çubuğundan kapatılabilir. Sıfıra ayarlanmış orijinal sesi yeniden açmak duyulur gain’i geri getirir.
- Bölüm önizlemesi gerçek yerel dosyayı çalar. Video önizlemesinde video saati esas alınır; 160 ms üzerinde sapma, yeniden oynatma veya döngüde müzik yeniden hizalanır. Normal aralıklarda sürekli seek yapılmaz. Bekleme, odak kaybı, arka plan ve export sırasında ses durur. Filtreli native video yolu da saat/volume/restart aktarır.
- Fotoğraf/kolaj+müzik süresi seçilen bölümün uzunluğudur. Videonun süresi korunur; müzik video t=0 anında seçili başlangıçtan başlar, bölüm sonunda durur. Video daha uzunsa orijinal ses devam edebilir; müzik kendiliğinden döngüye alınmaz. Video daha kısaysa müzik video sonunda kesilir.

## Export, taslak ve paylaşım

`Composition.music` ve `originalVolume` isteğe bağlı alanlardır; eski taslaklar geçerlidir. Ses değişiklikleri revizyon/geçmiş ve mevcut taslak yazıcısından geçer. İçe aktarılan ses taslak oturumuna ait olmalıdır; başka hesap/oturum, eksik dosya ve geçersiz aralıklar reddedilir. iOS konteyner yolu değiştiğinde ses URI’si de oturumla birlikte yeniden eşlenir. Geçmişin başvurduğu ses dosyaları taslak silinene kadar korunur.

Mevcut native encoder’a `AVMutableComposition` ve `AVAssetReaderAudioMixOutput` eklendi. Orijinal ses zaman damgaları korunur; müziğin seçili aralığı sıfır anına yerleştirilir. Bağımsız gain değerleri `AVMutableAudioMixInputParameters` üzerinden uygulanır; tek AAC izi mevcut MP4 yazıcısına beslenir. Görüntü kodlayıcısı/sahne çizimi kullanılmaya devam eder. Çıktı süre, codec, ses izi ve boyut açısından yeniden açılarak doğrulanır.

Galeriye kaydetme ve yayın kuyruğu aynı `renderExport` yolunu kullanır. Viewer bu MP4’ü oynatır; ayrı bir müzik akışı/yeniden arama yapmaz. Viewer’dan kendi Story’sini kaydetme yolu da videoyu dönüştürmeden indirir. Dolayısıyla kaydedilen ve Viewer’da sunulan ses aynı medya dosyasının AAC izidir. Canlı sunucuya yayın bu çalışma kapsamında denenmedi.

Native `audioVersion === 1` zorunludur. Eski development client müziği veya bağımsız gain’i sessizce atlayamaz; kullanıcıya yeni iOS derlemesi gerektiği bildirilir. JavaScript yenilemesi tek başına yeterli değildir.

## Otomatik doğrulama

- `npm run test:stories`: 186/186 geçti. Ses aralığı/hak/gain doğrulaması, fotoğraf/kolaj/video planları, sticker dönüşümü ve undo, gerçek içe aktarma dosya kopyaları, önbellek silindikten sonra kurtarma, hesap/oturum ayrımı, URI yeniden eşleme, eksik ses, önizleme saati/duraklama/arka plan, eski native sürümü reddetme ve mevcut Story regresyonları.
- `npm run typecheck:stories`: geçti.
- `npm run lint:stories`: geçti.
- iOS 16.4 arm64 simulator SDK ile `StoryExportPlan`, `StoryEncoder`, filtre bağımlılığı ve hata/iptal tanımları için Swift typecheck: geçti. Bu, tüm Expo uygulamasının derlendiği veya cihaza kurulduğu iddiası değildir.
- `python3 scripts/story-audio-native-qa.py`: macOS AVFoundation üzerinde gerçek encoder ile **7 MP4 çıktısı** üretildi, ffmpeg ile sesleri çözülüp frekans/genlikleri ölçüldü. Test kopyasında yalnız çıktı klasörü `/tmp` olarak değiştirildi; kamera/hesap verisi kullanılmadı. Sentetik sesler testte üretilir.

| Native senaryo | Süre | Doğrulama |
| --- | --- | --- |
| Fotoğraf + WAV müzik | 3 sn | H.264/AAC, doğru seçili bölüm ve müzik gain’i |
| Fotoğraf + MP3 müzik | 3 sn | Gerçek MP3 decode, bölüm ve gain |
| Fotoğraf + M4A müzik | 3 sn | Gerçek AAC/M4A decode, bölüm ve gain |
| Video + orijinal ses + müzik | 4 sn | Orijinal gain 0,25; müzik gain 0,5; bölüm sonrası müzik yok |
| Orijinal sesi kapalı video + müzik | 4 sn | Orijinal frekans yok; bölüm sonrası sessiz |
| Yalnız orijinal video sesi | 4 sn | Orijinal gain 0,5; müzik yok |
| İki gain de sıfır | 4 sn | Ses izi yok; görüntü/süre korunuyor |

Çıktılar 1080×1920; video/ses başlangıcı 0 ms. Seçim öncesi/sonrası farklı frekanslar kullanılarak yanlış aralığın alınmadığı ölçüldü. MP3/M4A için kaynak başlangıcından seçim de native miks katmanında doğrulandı. Negatif/aşan/çok kısa aralıklar ve iptal sinyali reddedildi. Ölçümler: [native-results.json](../../artifacts/qa/stories-phase12/native-results.json).

## Lisans ve teknik eksikler

- Kullanım izni doğrulanmış çevrim içi müzik API’si veya söz sağlayıcısı yapılandırılmadığından **çevrim içi katalog ve şarkı sözü eklenmedi**. Sağlayıcı eklenmeden önce Story’de görüntüyle birleştirme, paylaşım, indirme/export, bölge ve süre izinlerini kapsayan açık yetki ve gerçek API erişimi gerekir. Bir streaming aboneliği veya erişilebilir bir MP3 URL’si katalog izni olarak kabul edilmez.
- Yerel dosyanın DRM durumu native kontrol edilir. Eser/kayıt sahipliği veya gerekli kullanım/paylaşım izni kullanıcı tarafından açıkça beyan edilir; onay türü, zamanı ve sürümü taslakta tutulur. Bu beyan bağımsız bir lisans doğrulaması değildir. Dosya içeriğinden telif sahipliği otomatik olarak kanıtlanamaz; sunucu tarafı hak belgesi inceleme sistemi bu aşamada yoktur.
- Mevcut native export modülü iOS içindir. **Android native müzik analizi/MP4 export motoru henüz yoktur**; desteklenmeyen derleme başarılı export gibi gösterilmez. Web export da eklenmedi.
- WAV, MP3 ve M4A gerçek native fixture ile doğrulandı. AAC/AIFF/CAF seçimi decoder kontrolünden geçer; farklı üreticilerin dosyaları ve iCloud indirmesi fiziksel kabul kapsamındadır. Bozuk/DRM dosyaları kullanıcıya hata verir.
- Otomatik loudness normalizasyonu, limiter/ducking, fade, ses kaydı ve söz eşleme yoktur. İki yüksek seviye dosyayı karıştırırken seviyelerin kullanıcı tarafından düşürülmesi gerekebilir.
- Önizleme iki oynatıcı arasında saat düzeltmesi yapar; export tek zaman çizelgesinde örnek tabanlı mikstir. Bluetooth/telefon çağrısı/route değişikliği ve düşük donanımda duyulan gecikme fiziksel cihazda ölçülmelidir. Sıfır gecikme veya fiziksel performans kabulü iddia edilmez.

## Kullanıcıya bırakılan fiziksel kabul

1. Yeni iOS development build’i kur; fotoğraf, kolaj ve orijinal sesi olan/olmayan video üzerinde Files’tan WAV/MP3/M4A seç. İptalde eski taslağın korunmasını kontrol et.
2. Gerçek dalga formu, arama, bölüm sınırları, ±0,5 sn ve önizlemeyi dene; metadata’yı düzenle, dört sticker görünümünü, sürükle/büyüt/döndür/sil davranışını dene.
3. Orijinal ses ve müziği ayrı ayrı 0/25/50/100 seviyelerine getir. Video sesini kapat/aç. Videodan kısa ve uzun müzik bölümlerinde başlangıç/bitişi dinle.
4. Fotoğraf/kolaj+müziği galeriye MP4 kaydet; Story paylaş, Viewer’da ve Viewer’dan kaydedilen dosyada sesi/süreyi karşılaştır. Paylaşım tekrar denemesi ve ağ kesintisini kontrol et.
5. Uygulamayı kapat/aç, taslağı geri getir; hesap değiştir. Kaynak Files belgesi taşınsa bile özel kopyanın çalıştığını doğrula.
6. Arka plan/odak kaybı, çağrı, kulaklık/Bluetooth, sessiz anahtarı, uzun video ve düşük disk alanı senaryolarını dene. Kamera, grid, filtre, metin, sticker, GIF ve Viewer kontrollerini tekrar kontrol et.

## Teknik kaynaklar

- [Apple — AVMutableAudioMixInputParameters](https://developer.apple.com/documentation/avfoundation/avmutableaudiomixinputparameters)
- [Apple — AVAssetReaderAudioMixOutput](https://developer.apple.com/documentation/avfoundation/avassetreaderaudiomixoutput)
- [Apple — hasProtectedContent asynchronous property](https://developer.apple.com/documentation/avfoundation/avpartialasyncproperty/hasprotectedcontent)
