# Tam ekran medya sistemi — uygulama raporu

1 Kasım 2026

## Davranış

- Video tıklaması, kaynak ekranın erişilebilir gönderilerinden oluşan dikey video kuyruğunu açar. Sıra korunur, yinelenen medya ayıklanır; ana akışın mevcut sayfalama callback'i kullanılır.
- Görsel tıklaması, yalnızca ilgili gönderinin yatay galerisini seçilen öğeden açar. Karma medya sırası korunur. Yakınlaştırma ve sürükleme sırasında sayfa geçişi kilitlenir; sığdır düğmesi sıfırlar.
- Oynatıcıda duraklatma, ses, süre, dokunarak/sürükleyerek zaman seçimi, başa alma, sığdır/doldur ve hata halinde yeniden deneme bulunur. İlk kareye kadar varsa gönderinin küçük görseli gösterilir.
- Yalnızca aktif video oynatıcısı oluşturulur. Görüntüleyici açıkken alttaki akış videoları durdurulur. Uygulama veya web sekmesi arka plana geçtiğinde aktif oynatıcı bırakılır.
- Beğeni/kaydet ekranın mevcut callback'lerini kullanır; aynı gönderi/işlem için devam eden istek paylaşılır. Yorum sayısı kaynak listeye yansır. Yeniden paylaş ve alıntıla mevcut RepostAction üzerinden çalışır; alıntı ekranına geçerken görüntüleyici kapanır.
- Mobilde mevcut yorum bileşeni genişletilebilir alt paneldir; klavye açıkken yazma alanı korunur. Büyük ekranda yorumlar yan panelde açılır. Yorum paneli açıkken mobil medya geçişi ve oynatma durur.
- Paylaşım bağlantısı mevcut gönderi detay rotasına medya türü ve sıra parametresi ekler. Native paylaşım uygulamanın mevcut `duyonaexpo2` şemasını kullanır; web bağlantısı mevcut origin'i kullanır.
- Web geri/ileri hareketleri medya penceresine özel geçmiş kaydıyla yönetilir. Aynı sayfadaki pencere kapanışı Expo Router'ın akışı yeniden oluşturmasına neden olmaz. Açılışta/kapanışta erişilebilir odak yönetilir; Escape ve yön tuşları desteklenir.
- Komşu görsellerin ön yüklemesi en fazla iki istekle sınırlandırılır; hücresel/pahalı bağlantıda yapılmaz. Android'de uygun istekler iptal edilir; iOS'ta çalışan görsel ön yüklemesi tamamlanabilir, kuyruk sınırlı kalır. Yorum sorguları React Query iptal sinyalini HTTP isteğine aktarır.

## Başlıca dosyalar

| Dosya | Sorumluluk |
| --- | --- |
| `app/components/feed/PostMediaViewer.jsx` | Ortak modal, medya listesi, responsive yerleşim, yorum entegrasyonu |
| `app/components/feed/MediaVideoPlayer.jsx` | Video yaşam döngüsü ve oynatma kontrolleri |
| `app/components/feed/ZoomablePostImage.jsx` | Görsel yakınlaştırma/sürükleme |
| `app/components/feed/MediaActionRail.jsx`, `MediaControls.jsx` | Sosyal aksiyonlar ve erişilebilir kontroller |
| `app/src/hooks/useMediaSelection.js` | Seçim, browser history ve odak dönüşü |
| `app/src/lib/postMediaFeed.js` | Kaynak bağlamına bağlı medya sıralaması |
| `app/src/lib/postActionLock.js`, `sharePost.js`, `prefetchMediaImages.js` | İstek kilidi, bağlantı paylaşımı, sınırlı ön yükleme |
| `app/components/FeedPostCard.jsx`, `PostVideo.jsx`, `feed/PostContent.jsx`, `feed/PostActions.jsx` | Akıştan açılış ve ortak durum entegrasyonu |
| `app/components/comments/CommentsSheet.jsx`, `AppHeader.jsx` | Yorum alt paneli, klavye ve erişilebilir kapatma |
| `app/components/RepostAction.jsx` | Medya içinden alıntı rotasına kontrollü geçiş |
| `app/post/detail.jsx` | Medya parametreli doğrudan bağlantı |
| Home, profil, kullanıcı profili, kaydedilen/arşivlenen/beğenilen gönderiler, keşfet ekranları | Mevcut veri bağlamı ve yorum sayacı callback'leri |
| `app/src/services/commentsService.js`, `app/src/hooks/comments/usePostComments.js` | Sorgu iptali |

## Doğrulama

- Akış, medya sırası, gizlilik/render, geometri, aksiyon kilidi ve gezinme testleri: 27 başarılı.
- Browser history regresyon testleri: 2 başarılı. Geri/ileri medya seçimini geri getirir; başka rota veya başka gönderinin geçmişi engellenmez.
- Yeni medya bileşenleri, yardımcıları, seçim hook'u ve FeedPostCard üzerinde hedefli ESLint: başarılı.
- iOS simülatöründe gerçek video oynatımı, gerçek yorumların açılması, video arka planda görünürken durması ve klavyeyle yorum yazma alanının görünürlüğü kontrol edildi. Canlı hesaptan yorum/beğeni gönderilmedi.
- Yerel web testinde video oynatımı, ikinci videoya geçiş, galeriye ikinci görselden giriş, önceki görsele geçiş, yakınlaştırma/sıfırlama, yakınlaştırmada gezinme kilidi kontrol edildi.
- Yerel bellek verisiyle beğeni/kaydet yapıldı; kapatınca akıştaki 3 beğeni/1 kayıt ve iki işlem sayacı korundu. Tarayıcı ileri hareketi pencereyi aynı durumla yeniden açtı.
- 320, 375, 390, 768, 1024 ve 1440 piksel viewport geçişleri kontrol edildi. Mobil alt düzen ve masaüstü yan panel ayrımı doğrulandı.
- Son kaynakla `npx expo export --platform all --max-workers 2`: iOS, Android ve web paketleri başarıyla üretildi (`/tmp/duyona-media-delivery`).
- Geçici QA rotası ve ana sayfadaki test düğmesi kaldırıldı.

## Sınırlar ve kalan cihaz kontrolleri

- Android cihazında etkileşimli QA yapılmadı. Gerçek düşük güçlü cihaz, çok uzun oturum bellek profili, VoiceOver/TalkBack ve gerçek iki parmak pinch davranışı ayrıca cihazda kontrol edilmeli.
- Bu çalışma yeni backend veya öneri sistemi eklemez. Kuyruk, ekranın zaten aldığı yetkili veriye bağlıdır; sunucu erişimi iptal ederse mevcut istek hatası/yeniden deneme davranışı kullanılır.
- Native paylaşım şeması uygulamanın kurulu olmasını gerektirir. Universal Links/domain doğrulaması bu değişikliğin parçası değildir.
- Kaydedilenler gibi listelerde kaydı kaldırmak kartı listeden çıkarıyorsa karta bağlı görüntüleyici de kapanır.
- Projenin tamamı için temiz lint iddiası yoktur; CommentsSheet/RepostAction içindeki mevcut state-in-effect uyarıları bu kapsamdan bağımsızdır.
- Yakın görsel ön yüklemesi uygulanmıştır; aktif olmayan videolar önceden decode edilmez. Yavaş ağda sonraki videonun ilk yüklemesi bekleme gösterebilir.
