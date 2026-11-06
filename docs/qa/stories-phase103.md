# Phase 10.3 — Editör dokunma ve düzenleme

5 Kasım 2026. UX kodu ve otomatik/cihaz içi kontroller hazır. Kullanıcı iPhone'daki dört fiziksel hareket kontrolü için “Hepsi fiziksel testten geçti” sonucunu bildirdi. Sonraki faza geçilmedi.

## Ön koşullar

- Phase 10.2: mevcut kolaj altyapısı üzerinde kamera/galeri karışımı, sekiz şablon, taslak koruması ve dört gerçek JPEG export kanıtı incelendi. [10.2 raporu](stories-phase102.md).
- Phase 10.1: çok satırlı metin, bağımsız öğeler, iki parmak medya dönüşümü ve gerçek JPEG/MP4 kanıtı mevcut. Ancak canlı `/stories/publishing-capabilities` sorgusu hâlâ `text_mentions_version` desteği sunmuyor. Bu nedenle 10.1'in canlı metin içi mention paylaşımı tamamlanmış sayılmıyor. Mevcut backend paketinin kurulması gerekiyor; bu çalışma sunucuya dağıtım yapmadı. [10.1 raporu](stories-phase101-editor-ux.md).

## Uygulanan UX

- Metin/sticker sürüklerken yatay/dikey merkez kılavuzları. Ekran boyutundan bağımsız 6 point yakalama, 12 point bırakma eşiği; kılavuzun sınırda titremesi önlenir. Ortaya hizalanan koordinat taslağa ve export sahnesine gerçekten kaydedilir.
- Tek dokunma öğeyi seçer. Çift dokunma ilgili metin/sticker düzenleyicisini açar. Konum/bağlantı/kişi sticker'ının tek dokunmayla görünüm değiştirmesi korunur; çift dokunmada araya yanlış bir görünüm değişikliği girmez. Uzun basışla semantik sticker düzenleme de korunur.
- Aşağı sürüklemede çöp hedefi gösterilir. Silme, yalnızca tek parmakla görünen dairesel hedef üzerine bırakıldığında olur; ekranın herhangi bir alt kenarı silme alanı değildir. İptal edilen gesture veya iki parmak hareketi silmez.
- Seçili öğede düzenle/sil/seçimi bırak araçları gösterilir; genel ekleme araçları gizlenir. Sürüklerken menüler ve paylaşım düğmeleri gizlenir. Undo/redo ikonları yoktur; geçmiş modeli korunur.
- Arka plan/kolaj üzerinde tek parmak sürükleme medya konumunu değiştirmez ve yanlış medya seçimi/busy arayüzü üretmez. İki parmak hareketi başladığında dönüşüm etkinleşir; parmak sayısı değişiminde referans konum yenilenir. Grid hücreleri kendi dönüşümünü korur.
- Değiştirilmiş metin panelini kapatmadan önce açıkça vazgeçme onayı gerekir; çok satır ve native caret davranışı korunur. @mention araması mevcut gerçek kullanıcı servisiyle çalışır.
- Kılavuz ve çöp arayüzü geçicidir; composition şeması değiştirilmedi. Parent'a yalnız guide/trash durumu değişince bildirim gönderilir; kare başına güncellenen önizleme aktif öğede kalır.
- Mevcut kamera/galeri/Layout taslak kopyalama ve yazma sırası, yayınlama ve Viewer kuralları korunur. GIF ekleme arayüzü önceki kullanıcı kararı doğrultusunda kapalıdır; eski GIF katmanlarının bağımsız konumu/kimliği, düzenlenmesi ve video export uyumluluğu korunmuştur.

## Test sonuçları

- Story TypeScript ve ESLint geçti; değişen dosyalarda diff whitespace kontrolü temiz.
- Story testleri: **157/157**. Uygulama regresyon testleri: **288/288**.
- Gesture testleri: merkez yakalama/bırakma, farklı canvas boyutları, çift dokunma zaman/mesafe ayrımı, ikinci dokunmanın sürüklemeye dönüşmesi, pinch sonrası tek parmak, dairesel silme hedefi/iptal, gereksiz parent bildirimlerinin engellenmesi.
- Metin testleri: çok satır/son boşluklar, native caret sahipliği, ayrı katman kimliği/dönüşümü, değişiklikleri bırakma onayı ve @ öneri modunun açılması. Viewer'daki bağımsız mention hedefleri de regresyon testinden geçti.

Gerçek iPhone 13'te development inspector ile **programatik UI callback'leri** çalıştırıldı: seçim araçları, geçici kılavuz/çöp arayüzü, gerçek kişi önerisi, dört satır metin, bağımsız katmanın değişmemesi ve hizalı koordinatın diskten tekrar okunması doğrulandı. Bunlar fiziksel parmak testi değildir. Kamera/galeri/Grid geçişlerinin fiziksel kabulü de bu raporda geçmiş sayılmıyor.

Ortak snapshot renderer ve native encoder aynı düzenlemelerden şu gerçek dosyaları üretti:

| Çıktı | Boyut | Süre / ses | Bayt |
| --- | --- | --- | --- |
| JPEG | 1080 × 1920 | — | 116.163 |
| MP4 | 1080 × 1920 | 3 saniye, ses var | 112.114 |

Sentetik kaynak hash'i değişmedi; son çekim işaretçisi geri yüklendi. Yayınlama, DM, beğeni veya Fotoğraflar arşivine yazma yapılmadı. Kılavuzlar ve çöp hedefi export renderer'ının parçası değildir. Export dosyaları cihazda kaldı; yalnızca istenen ekran görüntüleri ve test metaverisi alındı.

## Fiziksel kabul — kullanıcı tarafından doğrulandı

Kullanıcıya ayrı yerel test sahnesi açıldı (`mw3pgusp-vwi0ffe4`). Kullanıcı 5 Kasım 2026'da aşağıdaki dört kontrolün tamamının fiziksel testten geçtiğini bildirdi:

1. Metin/sticker'ı merkeze sürükleme, kılavuz ve hassas hizalama.
2. Çift dokunarak doğru öğeyi düzenleme, Enter ile satır ve @kişi ekleme.
3. Aşağı sürükleme; çöp hedefinin dışında bırakınca koruma, hedefin üzerinde bırakınca silme.
4. Arka planı tek parmakla sürükleyememe; iki parmakla zoom/konumlandırma.

Bu sonuç kullanıcının gerçek parmakla yaptığı testtir; agent'ın programatik callback kontrolünden ayrı bir kabul kanıtıdır. Kamera/galeri/Grid geçişlerine ilişkin ek bir fiziksel test sonucu bildirilmedi. Phase 10.1'in canlı metin içi mention paylaşımı backend kurulumunu beklemeye devam eder. Android cihaz testi yapılmadı ve mevcut Android export/paylaşım kapısı değiştirilmedi.

## Kanıtlar

- [Merkez kılavuzları](../../artifacts/qa/stories-phase103/center-guides.png)
- [Silme hedefi](../../artifacts/qa/stories-phase103/trash-target.png)
- [Çok satırlı metin](../../artifacts/qa/stories-phase103/multiline-text.png)
- [Native sonuç](../../artifacts/qa/stories-phase103/native-results.json)
- [Story testleri](../../artifacts/qa/stories-phase103/stories-tests.log), [uygulama testleri](../../artifacts/qa/stories-phase103/app-tests.log)
- Tekrarlama: `node scripts/qa/stories-phase103-device.cjs` (bağlı development iPhone ve mevcut sentetik QA kaynakları gerekir).
