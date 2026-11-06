# Phase 10.2 — Kamera Layout ve editör

5 Kasım 2026. Sonraki faza geçilmedi. Backend değişikliği yok.

Mevcut `collage/templates`, karo yerleştirme, `TransformSurface`, composition ve JPEG export altyapısı kullanıldı. İkinci bir kolaj renderer'ı oluşturulmadı.

- Kamera sağ araç sırası: flaş, Layout, kamera değiştirme. Editör sağ araç sırası: metin, çıkartma, çizim, kaydet; videoda oynatma ve ses kontrolleri de burada.
- Layout: 2/3/4/6 fotoğraf; her sayı için Dengeli ve Vurgu olmak üzere sekiz mevcut şablon.
- Her karoya ayrı kamera çekimi veya galeri fotoğrafı eklenir. Karoya dokunmak kamera, galeriden değiştirme ve fotoğrafı kaldırma seçeneklerini açar. Kaynak dosyalar silinmez.
- İki parmakla bağımsız konumlandırma, zoom ve döndürme mevcut gesture altyapısını kullanır. Tek parmak dokunması karo menüsünü açar.
- Küçük şablona geçişte görünmeyen fotoğraflar ve kırpmalar altı yuvalı yerel taslakta kalır. Şablon büyütülünce ilk boş karo seçilir.
- Taslak yazıları sıraya alınır; kaynaklar kopyalanır. Aynı galeri fotoğrafını birden fazla karoda kullanmak bağımsız yerel kopyalar oluşturur.
- Tamamlanmamış Layout editöre gönderilmez. Tamamlanan Layout aynı 9:16 composition ile editöre aktarılır ve tek JPEG olur.
- Görünür undo/redo düğmeleri kaldırıldı; geçmiş ve geri alma altyapısı korundu. İşlevsiz müzik düğmesi kaldırıldı.

## Doğrulama

TypeScript ve Story lint kontrolleri geçti. Story testleri **148/148**, uygulama regresyon testleri **288/288** başarılı. Testler şablonların alanı boşluksuz kaplamasını, bağımsız kırpmayı, şablon geçişinde kaynakların korunmasını, taslak yazma sırasını, başarısız kopya sonrası tekrar denemeyi ve mevcut fotoğraf/video akışlarını kapsar.

Gerçek iPhone 13 üzerinde programatik olarak gerçek bileşen callback'leri kullanıldı. Native kamera çekimi ve gerçek galeri importu aynı kolajlarda birleştirildi. Dengeli/Vurgu geçişleri ve 6 → 2 → 6 kaynak koruması doğrulandı. Her sayı için ortak renderer ve native encoder ile gerçek JPEG üretildi:

| Karo | JPEG | Dosya boyutu |
| --- | --- | --- |
| 2 | 1080 × 1920 | 332.391 bayt |
| 3 | 1080 × 1920 | 440.668 bayt |
| 4 | 1080 × 1920 | 579.102 bayt |
| 6 | 1080 × 1920 | 649.728 bayt |

Kamera ve editör ekran görüntüleri incelendi. Sol üstteki koyu karo testte çekilen kamera fotoğrafıdır; boş karo değildir. Fotoğrafların kırpılması ekran görüntülerinde görünür; native export aynı renderer'ı kullanır. Kaynak fotoğraflar ve JPEG dosyaları çalışma alanına aktarılmadı; yalnızca istenen ekran görüntüleri ve test metaverisi alındı.

Bu test fiziksel parmak hareketi testi değildir. İki parmak hareketlerinin responder davranışı otomatik testlerle, iPhone'daki kırpma kaydı ise gerçek bileşen callback'iyle kontrol edildi. Android cihaz testi yapılmadı. Mevcut Android export/paylaşım kısıtları değiştirilmedi.

Test öncesi Layout taslağı ve son çekim işaretçisi geri yüklendi. Orijinal medya silinmedi; test yayını, DM, beğeni veya Fotoğraflar arşivine yazma yapılmadı. Test oturumları ayrı yerel kayıtlardır.

## Kanıtlar

- [Kamera ekranı](../../artifacts/qa/stories-phase102/camera-layout-6.png)
- [Editör ekranı](../../artifacts/qa/stories-phase102/editor-layout-6.png)
- [Son native test sonucu](../../artifacts/qa/stories-phase102/native-results.json)
- Test komutu: `node scripts/qa/stories-phase102-device.cjs` (bağlı geliştirme iPhone'u gerekir).

İlk cihaz turunda şablon büyütüldüğünde eski karonun seçili kalması bulundu, düzeltildi ve regresyon testi eklendi. Son cihaz turu dört şablonda başarılıdır; önceki tanı kayıtları `diagnostics/` altındadır.
