# Duyona Stories — Phase 03 galeri

5 Kasım 2026 · Dal: `codex/stories-v1-phase03-gallery`.
Korunan Phase 02 başlangıç commit'i: `3dbd07a`.

## Kamera için kısa kontrol

Kullanıcı Phase 02 kamera işlevlerinin iPhone 13'te çalıştığını doğruladı.
Bu fazda kamera yeniden yazılmadı; sistem seçicisini açan galeri kısayolu yeni
rotaya yönlendirildi. Kontrol sonucu:

| Alan | Kontrol ve sonuç |
| --- | --- |
| Flaş | Mevcut off/on/auto, fotoğraf flaşı ve arka kamera video torch bağlantıları korundu. Bu fazda ayrı fiziksel flaş denemesi yapılmadı. |
| Zoom | Mevcut pinch → native 0–1 aralığı korundu; sınır testleri geçti. |
| İzin reddi | İzin ver/Ayarlar yolları incelendi; Ayarlar dönüşünde kamera/mikrofon izinlerini yenileme eklendi. Native izin isteme hatası yakalanıyor. |
| Yaşam döngüsü | Blur/arka plan kayıt durdurma ve geç tamamlanan medyayı koruma testleri geçti. Native video oynatıcı zaten serbest bırakılmışken pause çağrısının teardown hatası giderildi. |

Cihazın izinleri test amacıyla değiştirilmedi. İzin reddi ve Ayarlar dönüşü
bu fazda fiziksel kullanıcı etkileşimiyle doğrulanmış sayılmıyor.

## Teslim edilenler

- Kamera sol altından açılan tam ekran galeri; 3 sütun, 4:5 hücreler.
- Albüm seçimi, fotoğraf/video küçük resimleri, video süresi.
- Tek seçimden doğrudan mevcut 9:16 editör rotasına geçiş.
- Sıralı numaralı çoklu seçim; en fazla 6 fotoğraf, karışık video seçimi engeli.
- 2–6 fotoğrafı bir Story kompozisyonuna aktaran, her sayı için iki hazır şablon.
- Kolaj hücresinde sürükleme, 1–4× pinch zoom ve hücre sınırında kırpma.
- Yerleşimi yerel kaydetme, başarısız kaydı yeniden deneme ve yeniden açma.
- Tam/sınırlı/reddedilmiş izinler, erişimi yönetme, boş liste, yükleme hatası,
  60'lık sayfalar, sanallaştırma ve eski albüm yanıtlarını yok sayma.
- iCloud medyasını seçim sırasında çözümleme; hazırlama sırasında iptal.

Yeni bağımlılık veya native modül eklenmedi. Eski Story kodu kullanılmadı.
Backend, veritabanı, orijinal kamera rulosu ve mevcut kullanıcı kayıtları
silinmedi/değiştirilmedi. Testler ayrı yerel medya kopyaları oluşturdu.

## Test sonuçları

| Kontrol | Sonuç |
| --- | --- |
| Story testleri | 34/34 geçti |
| Mevcut uygulama regresyonları | 106/106 geçti |
| Story TypeScript | Geçti |
| Story ve rotalar ESLint | Geçti |
| Tam iOS JavaScript/Hermes export | Geçti |
| Eski kod bağımlılığı ve Git whitespace kontrolü | Geçti |

Testler seçim sırası/yeniden numaralama, limit, izin sınıflaması, geç dönen albüm
istekleri, sayfalama/tekrar deneme, şablonların boşluksuz ve çakışmasız kaplaması,
zoom/pan sınırları, native adaptör iptali, gerçek geçici dosyalarda kalıcılık,
kayıtların seri yazılması ve hata kurtarmayı kapsar.

## Gerçek iPhone 13 kanıtı

Native API testi mevcut development istemcisinin Hermes ortamında çalıştı.
Bu test dokunmaları taklit etmez; galeri adaptörünü ve gerçek yerel medya
işleme/depolama kodunu doğrudan çağırır.

- İlk ve ikinci sayfada 60'ar medya okundu; 25 albüm listelendi, albüm sorgusu geçti.
- Altı gerçek fotoğraf JPEG'e çözümlendi: 2160×3840 ve 3024×4032 boyutları doğrulandı.
- Altı kaynak tek kolaj oturumuna kopyalandı; kayıt geri okundu.
- İlk hücrenin ölçeği değiştirildi, revision 1 kaydı yeniden okunarak doğrulandı.
- Önceki **Son çekim** işaretçisi test sonunda geri getirildi.
- Gerçek galeri videosu çözümlendi: 1080×1920, 32.534 saniye, ses izi mevcut.
- Yeni galeri ve aynı editör rotasındaki altı fotoğraflı kolaj iPhone ekranında görüldü.

[Native sonuçlar](stories-phase03-native.json)

Ekran görüntüleri yerel dosyalardır; kişisel medya içeren görüntüler Git'e eklenmedi:

- [iPhone 13 galeri](/tmp/duyona-stories-phase03/iphone13-gallery.png)
- [iPhone 13 kolaj](/tmp/duyona-stories-phase03/iphone13-collage.png)

Gri dişli development istemcisinin kontrolüdür. Kolaj görüntüsü native testin
hazırladığı gerçek medya oturumudur; kullanıcının ekranda altı hücreye dokunduğunun
kanıtı olarak sunulmaz.

## Kalan fiziksel kabul kontrolleri

- Ekranda sıralı seçim, albüm değiştirme ve tek dokunmayla editöre geçiş.
- Parmakla hücre sürükleme/pinch zoom ve şablon değiştirme hissi.
- Sınırlı izin kapsamını değiştirme, erişim reddi ve Ayarlar'dan geri dönüş.
- Yalnız iCloud'daki medya, bağlantı kesintisi ve çok büyük kütüphanede uzun kaydırma.
- Galeriden videoya geçişte kullanıcı oynatma/ses kontrolü.

Native iCloud çağrısı iptal edilemiyorsa UI iptali geç gelen sonucun kullanılmasını
engeller; işletim sistemi indirmesi arka planda tamamlanabilir. Kolaj şablonu
seçilince yeni hücrelerin konumu ortalanır. Detaylı kolaj araçları, metin/sticker,
export ve paylaşım Phase 04 veya sonraki fazlara bırakıldı.
**Phase 04'e geçilmedi.**

SDK kaynağı: [Expo SDK 57 MediaLibrary](https://docs.expo.dev/versions/v57.0.0/sdk/media-library/).
