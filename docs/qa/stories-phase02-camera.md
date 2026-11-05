# Duyona Stories — Phase 02 kamera

Tarih: 5 Kasım 2026. Dal: `codex/stories-v1-phase02-camera`.
Temel: `893b847` (yeni Phase 01). Eski mimari temizliği: `9ce7fa3`;
önceki Git yedeği: `49e611b`.

## Teslim edilen kapsam

- Ana sayfanın her iki kullanıcı görünümünde **Hikâyen +** girişi.
- Yeni tam ekran Expo Camera arayüzü: kapat, flaş, shutter, sistem galerisi,
  ön/arka kamera ve iki parmak zoom. Marka rengi `#B55239`.
- Tek dokunma fotoğraf, basılı tutma video; bırakınca durdurma, tek işlem
  kilidi, 60 saniye kayıt sınırı, izin/hata ve kaydetmeyi yeniden deneme.
- Çekimden doğrudan `/story/editor` rotasında 9:16 geçici medya alanına geçiş.
  Video oynatma/duraklatma ve ses kontrolü; ayrı önizleme rotası yok.
- Kalıcı yerel kopya, kompozisyon kaydı ve **Son çekim** ile geri dönüş.
- Yeni paket/native modül yok. Backend, veritabanı, eski kullanıcı verileri
  ve `artifacts` altındaki mevcut çalışma dosyaları değiştirilmedi.

## Otomatik doğrulama

| Kontrol | Sonuç |
| --- | --- |
| Story domain/çekim/depolama testleri | 17/17 geçti |
| Mevcut uygulama regresyonları | 106/106 geçti |
| Story TypeScript | Geçti |
| Story ve yeni rotaların ESLint kontrolü | Geçti |
| Tam iOS üretim JavaScript/Hermes export | Geçti |
| Git whitespace kontrolü | Geçti |

Çekim testleri çakışan istek, kısa basışta durdurma, unmount, hata ve tekrar
kaydetmeyi kapsar. Depolama testleri gerçek geçici dosyalarda kopyalama,
önbellek kaybından sonra kurtarma, boş dosya ve geçersiz kimlikleri sınar.
Native kamera/video işlemleri bu testlerde doğrulanmış sayılmaz.
Projenin genel lint kontrolündeki önceden mevcut hatalar bu fazın kapsamı dışındadır.

Komutlar:

```sh
npm run test:stories
npm run typecheck:stories
npm run lint:stories
node --test tests/*.test.cjs tests/*.test.mjs
npx expo export --platform ios --output-dir /tmp/duyona-stories-phase02-export --max-workers 2
```

## iPhone 13 kanıtı ve sınırlar

Duyona development uygulaması bağlı iPhone 13'te açıldı. Yeni `/story` rotası
cihazda görüntülendi ve Xcode ile gerçek cihaz ekran görüntüsü alındı:

![iPhone 13 kamera arayüzü](stories-phase02/iphone13-camera.png)

Görüntüde kamera alanı siyahtır; bu ekran görüntüsü canlı görüntünün doğru
çalıştığını kanıtlamaz. Sağ alttaki gri dişli development istemcisinin kontrolüdür.
Cihazın yeni `Documents/duyona-stories-v1/captures` klasöründe 1,3 MB
`source.jpg`, `session.json` ve `latest.json` bulundu. Bu, yerel dosyanın
varlığını doğrular; dosyanın hangi kullanıcı hareketiyle oluştuğu gözlemlenmedi.

Kullanıcı fiziksel çekim testlerini kendisinin yapacağını belirtti.
Bu nedenle aşağıdaki maddeler **cihaz kabulü bekliyor**:

- Ana sayfadan giriş, canlı görüntü ve tasarım onayı.
- Dokunarak fotoğraf ve doğrudan 9:16 editöre geçiş.
- 2–3 saniye basılı tutarak video; bırakınca bitirme, gerçek görüntü/ses oynatma.
- Ön/arka kamera, flaş açık/kapalı/otomatik, iki parmak zoom.
- İzin reddi/yeniden izin verme, arka plana alma, kapatıp Son çekim ile açma.
- Galeriden fotoğraf/video ve kaydetme hatası durumları.

İlk mikrofon izninden sonra video için yeniden basılı tutmak gerekir.
Android için native mod değişimini bekleyen yol eklendi; Android cihaz testi yok.
Video metadata çözümleme hatasında ham video korunur, ancak bu ham dosyalar için
kurtarma arayüzü ve otomatik alan temizliği henüz yoktur. Bu faz medya silmez.

Phase 03, gelişmiş editör, özel galeri, kolaj, export, paylaşım ve Viewer
uygulanmadı. Kamera için fiziksel kabul verilmiş sayılmıyor.

API kontrolü: [Expo SDK 57 Camera](https://docs.expo.dev/versions/v57.0.0/sdk/camera/)
ve projede kurulu paketlerin TypeScript/native kaynakları.
