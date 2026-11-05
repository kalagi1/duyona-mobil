# Duyona Stories — Phase 04 editör

5 Kasım 2026 · Dal: `codex/stories-v1-phase04-editor`.
Başlangıç sürümü: `8e9673d` (Phase 03).

## Sonuç

Fotoğraf, video ve kolaj mevcut `/story/editor` rotasında ortak, 9:16 bir
editörde açılıyor. Kamera ve galeri kaynak dosyaları değiştirilmedi. Önceki geçici
sunum bileşenleri ortak editörle değiştirildi; medya ve kolaj sözleşmeleri korundu.

- Dokunarak seçim, sürükleme, pinch zoom ve döndürme.
- Kolaj hücresine kırpma; döndürme sırasında boş kenar açılmasını engelleme.
- Şablon değiştirirken kaynak fotoğrafları, hücre kimliklerini, konum/zoom/dönüş
  değerlerini ve mevcut katmanları koruma. Yeni hücrede gösterim sınırlandırılır;
  geri dönüldüğünde kayıtlı düzenleme kaybolmaz.
- Video oynatma/duraklatma ve ses açma/kapatma; gerçek native durum olayları.
- Her biten hareket için tek geri alma adımı; 60 adımlık geri al/yeniden yap.
- Yerel kompozisyon kaydı, hata/yeniden deneme ve kayıt tamamlanmadan çıkışı engelleme.
- Çıkışta **Devam et / Değişiklikleri iptal et / Koru ve çık** seçenekleri.
  İptal, bu editör açılışındaki sahneyi geri yükler; kaynak medya silinmez.

Üstteki metin, sticker/GIF, müzik, çizim ve medya kaydetme/export araçları
**devre dışıdır**. Alttaki **Hikâyen / Yakın Arkadaşlar** butonları devre dışıdır;
“Paylaşım yakında” yazısı görünür. Kompozisyonu yerelde saklamak, gerçek medya
export'u veya paylaşım olarak sunulmaz. **Phase 05'e geçilmedi.**

## Otomatik kontroller

| Kontrol | Sonuç |
| --- | --- |
| Story testleri | 42/42 geçti |
| Uygulama regresyonları | Çalıştırılan mevcut ağaçta 133/133 geçti |
| Story TypeScript | Geçti |
| Story ve rotalar ESLint | Geçti |
| Tam iOS JavaScript/Hermes export | Geçti |
| Story kapsamındaki Git whitespace / eski bağımlılık kontrolü | Geçti |

Yeni testler: monoton revision, undo/redo sonrası dal değiştirme, iptal başlangıç
sahnesi, geçmiş sınırı, şablonlarda fotoğraf/katman/transform korunması, parmak
merkezi etrafında birleşik dönüşüm, döndürülmüş hücrelerin dört köşeyi kaplaması,
kayıt sırasında iptal ve başarısız geri yüklemede çıkışın engellenmesi.

Regresyon sayısı Phase 03'e göre arttı: depoda eşzamanlı başka özellik/test
çalışmaları bulunuyor. Bu fazın commit'i yalnızca Story editörü ve QA dosyalarını
kapsar; diğer çalışmalar commit'e alınmaz.

## Gerçek iPhone 13 doğrulaması

Xcode/devicectl ile bağlı iPhone 13'te gerçek uygulama açıldı. Native API testinde
ayrı yerel test oturumları kullanıldı; kaynak oturum ve önceki **Son çekim**
işaretçisi korundu.

- Döndürülmüş kolaj ve şablon değişikliği native dosyalara yazılıp geri okundu.
- Undo/redo ve iptalden sonra başlangıç sahnesi geri yüklendi.
- Tek fotoğrafın zoom/dönüş bilgisi kayıttan geri okundu.
- Gerçek 1080×1920, 32.534 saniyelik videonun native oynatma zamanı ilerledi.
- Native pause ve muted=true/false değerleri kontrol edildi; sessiz durumu
  kompozisyona yazılıp tekrar okundu. Hoparlör sesinin işitilmesi test edilmedi.
- Fotoğraf, kolaj ve video editörleri cihaz ekranında görüntülendi.

[Native test sonucu](stories-phase04-native.json)

Gerçek cihaz ekran görüntüleri (kişisel medya içerdiği için yerel dosyalarda tutuldu):

- [Fotoğraf editörü](/tmp/duyona-stories-phase04/iphone13-photo-editor.png)
- [Kolaj editörü](/tmp/duyona-stories-phase04/iphone13-collage-editor.png)
- [Video editörü](/tmp/duyona-stories-phase04/iphone13-video-editor.png)

Gri dişli development istemcisinin kontrolüdür. Ekranlardaki düzenlenmiş test
sahneleri native test tarafından hazırlanıp gerçek editör rotasında açıldı.
Bu, fiziksel parmak hareketlerinin yapıldığı iddiası değildir.

## Kalan kabul kontrolleri

Parmakla sürükleme/pinch/döndürmenin hissi, ekran üzerindeki undo/redo tuşları ve
çıkış/iptal diyaloglarının uçtan uca dokunma testi kullanıcı kabulünü bekliyor.
İlgili model, geometri, kalıcılık ve native oynatma testleri geçti; bu maddeler
fiziksel etkileşimle doğrulanmış olarak işaretlenmedi. Android cihaz testi yapılmadı.
Geri alma geçmişi editör ziyareti boyunca tutulur; uygulama yeniden açıldığında
son kayıtlı sahne yüklenir, geçmiş yeniden başlar.

Yeni bağımlılık, native modül, backend/veritabanı değişikliği, export veya paylaşım
çağrısı eklenmedi.

Kaynaklar: [Expo SDK 57 Video](https://docs.expo.dev/versions/v57.0.0/sdk/video/),
[React Native transforms](https://reactnative.dev/docs/transforms) ve kurulu paketlerin tip/native kaynakları.
