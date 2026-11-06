# Story video uyumluluk yaması — 5 Kasım 2026

Ön koşul: `duyona-api-2026-11-05` toplu paketi başarıyla kurulmuş olmalı. Bu yama yalnız StoryMediaValidation ve StoryPublishingController dosyalarını günceller. Dosyaların eski/yeni SHA256 değerlerini karşılaştırır; başka bir değişiklik yapılmışsa üzerine yazmadan durur.

Gönderilerdeki çalışan yaklaşım gibi düzenlenmiş medya dosyası sunucuda yeniden kodlanmaz. Projede zaten bulunan `james-heinrich/getid3` ile MP4 metadata denetimi eklenmiştir. ffprobe yokken veya PHP proc_open kapalıyken yeni bir sistem paketi, root/sudo, Composer güncellemesi ya da migration gerekmez. Gönderi video akışının kodu değiştirilmedi.

## Yükleme

ZIP'i Plesk'te **Ana dizine**, `api.duyona.com` klasörünün yanına yükleyin. Tekrar tam backend paketini yüklemeyin.

```bash
cd ~ &&
unzip -n story-video-compat-2026-11-05.zip &&
bash "$HOME/story-video-compat-2026-11-05/install.sh" \
  "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

Script mevcut PHP 8.3 yolunu kullanır; farklıysa `PHP_BIN` ile belirtin. Önce paket bütünlüğünü ve değişecek iki dosyayı kontrol eder. Ardından sentetik H.264/AAC örneğini **ffprobe kullanmadan**, veritabanına yükleme/yayın kaydı eklemeden denetler. `PHP VIDEO CHECK OK` görülmezse canlı kaynak değiştirilmez.

İki dosya özel yedek dizinine kopyalanır, uygulama kısa süreli bakıma alınır, dosyalar güncellenir ve bakım kapatılır. `.env`, kullanıcı kayıtları ve mevcut medya dosyaları değiştirilmez. Hata varsa çıktıyı paylaşın; scripti değiştirilmiş dosya kontrolünü atlayacak şekilde düzenlemeyin.

## Doğrulanan davranış

- 30 MiB dosya sınırı, JPEG/PNG kontrolü ve kapak boyut uyumu korunur.
- PHP yolu tamamlanmış MP4 yapısını, tek H.264 video/isteğe bağlı tek AAC ses izini, pozitif süre/kare sayısını ve çözünürlük sınırını kontrol eder. Kesik/boyutu tutarsız dosyalar, parçalı MP4 ve farklı codec reddedilir.
- Yüklenen MP4 yeniden kodlanmaz; SHA256 karşılaştırmasıyla dosya içeriğinin korunduğu test edildi. Böylece cihaz export'unun görüntüsü ve ses zamanlaması değiştirilmez.
- ffprobe mevcut ve çalıştırılabilir ortamda eski denetim yolu korunur. PHP yolu sıkıştırılmış her kareyi çözümlemez; metadata doğrulamasını tam video decode testi olarak sunmuyoruz. [getID3 kaynak açıklaması](https://github.com/JamesHeinrich/getID3).
- Yeni Story özel depolama, yetkili medya erişimi, yakın arkadaş/gizlilik ve 24 saatlik süre kuralları değişmez.

## Kullanıcı kabulü

Mobil development uygulamasını Reload ile yenileyin. Ana sayfa → Hikâyen + → fotoğraf/video/kolaj → düzenleme → Hikâyen veya Yakın Arkadaşlar akışını deneyin. Video için bu backend yaması kurulmuş olmalı; eski yetenek yanıtı görünüyorsa editörde “Tekrar kontrol et” kullanın.

Paylaşım düğmelerinin yüklemeyi gerçek yayın onayına kadar takip ettiğini, hata sonrası yeniden denemenin tek Story oluşturduğunu ve ana sayfada aktif sayının güncellendiğini kontrol edin. Yakın arkadaş listeniz boşsa düğme kapalıdır; mevcut liste düzenleme ekranına bağlantı bulunur.

Fiziksel iPhone ve gerçek hesapla paylaşım kabulü kullanıcının isteğiyle kullanıcıya bırakıldı. Bu paket canlı sunucuda henüz uygulanmış kabul edilmez. Android export eksik olduğu için Android paylaşımı kapalıdır. Phase 08 Viewer bu çalışmada yapılmadı; ana sayfadaki Hikâyen + kamera girişidir.
