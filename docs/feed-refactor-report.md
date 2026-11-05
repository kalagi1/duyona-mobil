# DuYonDa feed refactor — teslim raporu

## Uygulanan mimari

`FeedPostCard` mevcut dış API’sini koruyan ortak giriş noktasıdır. Gönderi kimliğine bağlı iç state, `PostShell`, `PostHeader`, `PostContent`, `PostActions` ve `AudioSeekWave` üzerinden sunulur. `BookNoteCard`, `PostVideo`, `RepostAction`, `HashtagText` ve avatar menüsü yeniden kullanıldı. Ana sayfanın ayrı renderPost arayüzü ortak sisteme geçirildi; mevcut ağ istekleri ve ses controller’ı ana sayfada kaldı.

660 px azami genişlik, 42 px avatar, 44 px temel aksiyon hedefi, 15/23 px gövde metni, 12 px metadata ve 14 px medya radius’u `app/src/theme/feed.js` üzerinden yönetilir. Mevcut marka rengi ve font altyapısı korundu. `feedAppearance.js`, mevcut `@duyona_theme` tercihine abone olur; storage her kart için tekrar okunmaz. Açık/koyu feed renkleri ve tema değişim bildirimi merkezileştirildi. Kullanıcının yazıya kaydettiği renk/biçim metadata’sı tema dönüşümüne sokulmaz.

## Yüzeyler

| Yüzey | Entegrasyon |
| --- | --- |
| Ana sayfa | Ayrı render kaldırıldı; FeedPostCard kullanılıyor. Like/save rollback, menüler, yorum callback’i, pagination ve tek ses player yönetimi mevcut ekran tarafından yürütülüyor. |
| Profil ve kullanıcı profil sekmeleri | Mevcut FeedPostCard çağrıları otomatik olarak ortak tasarımı alıyor. |
| Keşfet hashtag/arama sonuçları | Mevcut ortak kart üzerinden güncellendi. Kullanıcı/oda arama sonuçları gönderiye dönüştürülmedi. |
| En çok beğenilenler | Ayrı dekoratif kart yerine FeedPostCard; sıralama ve kategori filtreleri korundu. Like/save callback’i olmayan önizlemede bu aksiyonlar disabled. |
| Gönderi detay | Ortak tasarım, mevcut `detail` davranışı, yorum hedefleri ve lightbox devam ediyor. |
| Kaydedilenler / arşiv | Mevcut ortak kart çağrıları güncellendi. |
| Repost | İzin kontrollü RepostAction ve reposted_by banner korundu. |
| Günün Sözleri | Ayrı `/daily-quotes/published` kaynağı; sosyal gönderi modeline zorlanmadı. |

## İçerik ve davranışlar

- Düşünce tırnak görseli ve expand/collapse davranışı korunuyor; saklanan metne tırnak eklenmiyor.
- Şiirde iç satır girintileri ve çoklu kıta boşluklarını daraltan sunum işlemi kaldırıldı. Hizalama ve kaydedilmiş font ailesi/stili/ağırlığı taşınıyor. Anonim şiirin varsayılan yazar satırı profil adını açığa çıkarmıyor.
- Kapak medya alanından veya kitap metadata’sından gelse de kitap aynı bileşende gösteriliyor. Yazar, tür, kesirli 0–5 puan, okuma durumu, özet, alıntı ve spoiler davranışları korunuyor. Kapaklı kitaplarda eskiden atlanan beğeni/yorum alanları ortak aksiyon sistemine bağlandı.
- Tekli görseller genişliğe uyumlu, oranı sınırlı ve en fazla 420 px yüksek. Galeri önizlemeleri içerik genişliğinden ölçülüyor; detay lightbox ve pinch davranışı korunuyor. Ekran dönüşünde genişlik güncelleniyor.
- Ses sunumu kompakt ve gerçek playback ilerlemesini gösteriyor. Örnek ses verisini temsil etmeyen dekoratif animasyon çubukları yerine mevcut seek davranışı kullanılıyor. Erişilebilir ileri/geri sarma eklendi. Ana sayfanın tek-player ve görünürlük/route durdurma sahipliği korundu.
- Video görünürlüğe bağlı mevcut oynatma/mute politikası korunuyor. Player API’sine bağlı oynat/duraklat, tam ekran, yüklenme ve hata sunumları eklendi.
- İç aksiyonlar parent navigation’ı tetiklemeden mevcut callback’lere bağlı. Görünür sayaçlar, gizli beğeniler, kapalı yorumlar ve repost izni korunuyor. Yeni API, bağımlılık veya migration yok.

## Değişen dosyalar

Mevcut dosyalar:

- `app/components/FeedPostCard.jsx`: ortak state/controller ve bileşen composition.
- `app/components/BookNoteCard.jsx`: kompakt metadata, kapak etkileşimi, kesirli puan, tema.
- `app/components/PostVideo.jsx`: erişilebilir gerçek player kontrolleri ve durumları.
- `app/components/RepostAction.jsx`: erişilebilir hedef boyutu, propagation, tema.
- `app/home/index.jsx`: ortak renderer, kontrollü ses adaptörü, artık kullanılmayan feed yardımcıları/çift medya ölçümünün temizlenmesi.
- `app/discover/liked.jsx`: ortak renderer.
- `app/profile/theme.jsx`: mevcut tercihin feed abonelerine bildirilmesi.

Yeni dosyalar:

- `app/components/feed/{PostShell,PostHeader,PostContent,PostActions,AudioSeekWave}.jsx`
- `app/components/feed/styles.js`
- `app/src/theme/{feed,feedAppearance}.js`
- `app/src/lib/{feedPresentation,feedMediaUrl}.js`
- `tests/feed-presentation.test.mjs`
- `tests/feed-render.test.cjs`
- `tests/helpers/feed-render.cjs`
- `docs/feed-refactor-audit.md`, bu rapor.

Çalışma alanındaki önceden yapılmış değişiklikler korunmuştur; git diff içinde bu çalışma dışındaki değişiklikler de vardır.

## Doğrulama

- `node --test tests/*.test.mjs tests/*.test.cjs`: **16/16 başarılı**. Mevcut 4 bildirim testi dahil. Tipler, eksik veri, şiir boşluk/hizalama, tırnak, kitap metadata/kesirli puan/spoiler, anonim görünüm, callback kimliği ve event propagation, responsive geometri ve koyu tema metin kontrastı kapsanıyor.
- Yeni ortak feed bileşenleri, FeedPostCard, BookNoteCard, PostVideo, yeni yardımcı/token dosyaları, tema ekranı ve liked keşfet: **ESLint 0 hata / 0 uyarı**.
- Ana sayfa: başlangıçta 97 hata / 24 uyarı; refactor sonunda 95 hata / 21 uyarı. RepostAction’daki mevcut `set-state-in-effect` lint hatası devam ediyor. Dolayısıyla tüm proje lint’i başarılı olarak raporlanmıyor.
- `CI=1 expo export --platform ios --output-dir /tmp/duyona-feed-delivery --no-bytecode`: **başarılı**, iOS JavaScript bundle ve asset export’u üretildi. Bu bir imzalı native IPA/Xcode derlemesi değildir.
- Gerçek ortak JSX ve React Native Web stilleriyle üretilmiş örnek veri önizlemelerinde 320, 375, 390, 768, 1024 ve 1440 px viewport ölçüldü: belge yatay taşması ve ekran dışında aksiyon bulunmadı. 320 px koyu tema ve 390/1440 px açık tema ekran görüntüleri incelendi. Görsel kontrolde bulunan separator taşması düzeltildi. Slider’ın erişilebilir başlangıç değeri 0 olarak doğrulandı.

## Sınırlar ve kalan doğrulama

- Render testlerinde native player, navigation, premium badge ve ikon sınırları mock’tur. Ekran görüntüleri oturum açılmış gerçek uygulamanın uçtan uca testi değildir; medya fixture URL’leri gerçek fotoğraf/video sağlamaz.
- Gerçek iOS/Android cihazda ses sürükleme/route değişimi, video fullscreen/mute/visibility, lightbox pinch, pagination sırasında scroll performansı ve ekran okuyucu kontrolü yapılmadı. Canlı API like/save/repost hata rollback’i ve gizlilik geçişleri cihazda ayrıca doğrulanmalı; controller/service sözleşmeleri değiştirilmedi.
- FPS, bellek veya büyük feed performans benchmark’ı yapılmadı. Yeni virtualization veya rastgele memoization eklenmedi; ana sayfadaki çift resim ölçümü kaldırıldı.
- Koyu görünüm bu çalışmanın ortak feed alanına uygulanır. Diğer sayfa chrome’u, composer ve genel uygulama ayarlarının tamamı için bir koyu tema dönüşümü yapılmadı.
- Bu checkout’ta nested quoted-post alanı veya quote-composer API sözleşmesi bulunamadı. Kitabın `isQuote` metin modu ve Günün Sözleri, gönderi referansı alıntısından farklıdır. Varsayımsal alanlar/recursion eklenmedi; başka bir branch/backend sözleşmesindeki alıntı akışı burada doğrulanmış değildir.
