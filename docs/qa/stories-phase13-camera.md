# Duyona Stories — Phase 13: Gelişmiş kamera

5 Kasım 2026. Mevcut Expo Camera ve StoryEncoder genişletildi; ikinci kamera veya MP4 yazıcısı oluşturulmadı. Phase 14'e geçilmedi. Fiziksel cihaz kabulü kullanıcıya bırakıldı.

## Eklenenler

- **Normal:** tek dokunuş fotoğraf; basılı tutma video, bırakma durdurur. Hız 1x ise mevcut hızlı kayıt → taslak → editör yolu kullanılır.
- **Boomerang:** tek dokunuşla en fazla 2 saniye kayıt; gerçek ileri/geri kare dizisiyle sessiz H.264 MP4 üretilir. Uç kareler gereksiz yere çiftlenmez; yaklaşık 3,93 saniyelik bir çevrim oluşur. Editörün mevcut döngülü video önizlemesi bu çevrimi tekrarlar.
- **Eller Serbest:** ilk dokunuş başlatır, bırakma kaydı durdurmaz; ikinci dokunuş durdurur.
- **Zamanlayıcı:** fotoğraf için 3/10 saniye. Saatin son anına göre hesaplanır; geciken JS tick'i sayımı uzatmaz. Deklanşöre tekrar dokunma, geri tuşu, odak kaybı ve arka plan sayımı iptal eder.
- **Hız:** destek bildiren native derlemelerde 0.5x / 1x / 2x. Kaydın gerçek görüntü ve ses zaman çizelgesi yeniden ölçeklenir; 30 fps çıktıda 0.5x için kareler tutulur, 2x için gerekli kareler atlanır. Sesin perdesi spectral time stretching ile korunur.
- Yatay mod kaydırma ve dokunulabilir mod şeridi; aktif modda sade Duyona rengi çizgi. Flaş, Layout/grid, hız, zamanlayıcı, filtre ve kamera değiştirme araçları sağdaki dikey rayda. İki parmak zoom korunur.
- Kayıt süresi, süre sınırı ve ilerleme halkası. Kayıt/hazırlık/saklama sırasında galeri, modlar, kamera değiştirme ve geri gezinme kilitlenir. Geri sayım iptal edilebilir.
- Kamera izni reddinde Ayarlar yönlendirmesi; mikrofon izni fotoğraf için istenmez. Boomerang sessiz olduğundan mikrofon istemez. Sesli normal/eller serbest kayıtta mikrofon izni gerekir.

## Veri ve yaşam döngüsü

Arka plana geçişte kayda tek durdurma isteği gönderilir; kamera, kayıt sonucu teslim edilene kadar tutulur. Sonuç güvenle saklanır; arka planda editöre gezinme yapılmaz. Kamera hazırlığındaki gecikmiş izin/ready cevapları, iptal edilmiş bir çekimi başlatamaz.

Boomerang/hız işlemi öncesinde ham kayıt hesap kapsamlı taslak klasörüne kalıcı kopyalanır. İşlenecek mod/hız manifestte tutulur. Native çıktı doğrulandıktan ve taslağa kopyalandıktan sonra manifest atomik olarak değiştirilir; ham dosya ve orijinal manifest yedeği korunur. Yarım kalan taslak “İşlemeye devam et” olarak görünür; editörde açılması işlemi yeniden başlatır. İşleme başarısızsa ham kaynak silinmez; aynı taslak tekrar denenebilir. Mevcut taslak revizyonları, sahiplik, kolaj, müzik, filtre, sticker ve paylaşım yolları korunur.

## Otomatik doğrulama

Son doğrulama: **208/208 Story testi geçti. TypeScript, ESLint ve iOS SDK Swift typecheck temiz.** 4 gerçek kamera MP4 testi ve 7 gerçek müzik MP4 regresyon testi geçti. Ham günlükler `artifacts/qa/stories-phase13/` altındadır.

- Story test paketi: mod kaydırma, gerçek destek kapısı, geri sayımın 3/10 saniyelik son anı ve iptali, tek kamera/tek kayıt, normal basılı tutma, eller serbest ikinci dokunuş, izin reddi, arka planda durdurma, gezinme kilidi, ham taslak kurtarma ve atomik tamamlama; mevcut Story regresyonları.
- TypeScript ve ESLint kontrolleri.
- iOS 16.4 simulator SDK ile encoder/plan/filtre bağımlılığı Swift typecheck. Bu kontrol tüm Expo uygulamasının derlendiği veya cihaza kurulduğu anlamına gelmez.
- `python3 scripts/story-camera-native-qa.py`: macOS AVFoundation üzerinde üretim encoder'ı ile 4 gerçek MP4; sentetik kaynak dışında kullanıcı verisi yok. Test kopyasında yalnız çıktı klasörü `/tmp` olarak değiştirilir.

| Senaryo | 4 sn kaynağın çıktısı | Ölçüm |
| --- | --- | --- |
| 1x | 4 sn, 120 kare | 30 fps, H.264/AAC, ses/görüntü başlangıcı 0 ms |
| 0.5x | 8 sn, 240 kare | 30 fps, ses işaretleri doğru zamanda ve aynı perdede |
| 2x | 2 sn, 60 kare | 30 fps, ses işaretleri doğru zamanda ve aynı perdede |
| Boomerang | ilk 2 sn → 3,933 sn, 118 kare | ileri/geri kare parlaklık sırası eşleşir; ses izi yok |

[Native ölçümler](../../artifacts/qa/stories-phase13/camera-native-results.json). Phase 12 sesli MP4 testleri de genişletilen encoder üzerinde regresyon olarak çalıştırılır.

## Sınırlar ve gerekli derleme

- Boomerang/hız için **yeni iOS development build** gerekir. `cameraEffectsVersion: 1` ve gerçek H.264 yazıcı desteği sorgulanır; destek yoksa kontroller gösterilmez. JavaScript yenilemesi native desteği eklemez.
- Android'de mevcut kamera, Normal, Eller Serbest ve zamanlayıcı kullanılabilir; Android native Boomerang/hız encoder'ı henüz yoktur ve bu seçenekler gösterilmez. Android davranışı fiziksel olarak doğrulanmadı.
- 0.5x, standart kaydın oynatma hızını değiştirir; 120/240 fps sensör ağır çekimi veya üretilmiş ara kare iddiası yoktur. Çıkış 30 fps. Yavaş mod kaynak sınırı 30 sn, diğer normal videolar 60 sn; sonuç en fazla yaklaşık 60 sn ve mevcut 30 MB export sınırındadır.
- Boomerang bilinçli olarak sessizdir ve en fazla 2 sn kaynağı işler. Viewer mevcut video süresi sonunda normal Story akışına devam eder; Viewer'a ayrı bir oynatma sistemi eklenmedi.
- Zamanlayıcı fotoğraf içindir; zamanlanmış video başlangıcı eklenmedi. Filtre/pozlama ile kayıt açılışının gerçek hızı, düşük donanımda işlem süresi, termal davranış ve kesintiler fiziksel kabul kapsamındadır. Canlı sunucuya yayın yapılmadı.

## Kullanıcıya bırakılan cihaz kabulü

1. Yeni iOS derlemesinde ön/arka kamera, flaş, iki parmak zoom, filtre, galeri ve Layout'u dene.
2. Normal tap/hold/release; Eller Serbest başlat/bırak/durdur; 3/10 sn zamanlayıcı, iptal, geri ve arka plan senaryolarını dene.
3. Boomerang'ı editörde oynatıp MP4 olarak kaydet; gerçek ileri/geri hareketi ve çevrim birleşimini kontrol et. 0.5x/2x videolarda hareket, konuşma sesi, süre ve yönü kontrol et.
4. Kayıt sırasında mod/galeri/kamera/geri kontrollerinin ekran değiştirmediğini; arka plan veya çağrı sonrasında kaydın güvenli saklandığını kontrol et.
5. İşleme sırasında uygulamayı kapat/aç; taslağı açarak işlemi tamamla. Düşük disk, izin reddi ve hesap değişikliğini dene.
6. Çekilmiş medyaya metin, müzik, sticker/GIF ekleyip taslağı yeniden aç; kaydet/paylaş/Viewer yolunu karşılaştır.

## Teknik kaynaklar

- [Apple — AVMutableComposition.scaleTimeRange](https://developer.apple.com/documentation/avfoundation/avmutablecomposition/scaletimerange(_:toduration:))
- [Apple — AVAssetImageGenerator.image(at:)](https://developer.apple.com/documentation/avfoundation/avassetimagegenerator/image(at:))
