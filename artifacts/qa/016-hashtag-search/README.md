# 016 — Hashtag araması: iOS canlı kontrol

5 Kasım 2026 · iPhone 16 · iOS 18.4 · mevcut oturum / güncel Metro kodu

## Sonuç: canlı kabul tamamlanmadı

- Keşfet → Arama açılıp `#` yazıldı. Yüklemeden sonra
  “Etiketler yüklenemedi” ve “Tekrar dene” göründü.
- Canlı sunucuya kimlik bilgisi içermeyen HTTP kontrolünde
  `https://api.duyona.com/public/api/hashtags` **404** döndü.
  Aynı kontrolde mevcut `/api/posts` endpoint'i **401** döndü
  (oturum gerektiriyor; route mevcut).
- Dolayısıyla popüler etiketler, yazdıkça önerilerin filtrelenmesi ve öneriye
  dokunarak yönlendirme canlı verilerle doğrulanamadı. Bunlar geçti sayılmamalı.
- Bağımsız olarak seçili etiket rotası
  `duyonaexpo2://discover/search?hashtag=psikoloji` açıldı.
  Ekranda `#psikoloji` başlığı ve **8 gönderi** görüldü.
  `selected-psikoloji-iphone16.png` gerçek simülatör görüntüsüdür.
- Öneriye dokunma adımı, doğrudan rota açılmasıyla aynı test değildir.

## Gerekli sonraki adım

Yeni backend route'u canlı sunucuya alınmalı:

- routes/api.php içindeki GET /hashtags kaydı
- app/Http/Controllers/Api/PostController.php içindeki hashtags metodu
- app/Services/HashtagCatalog.php

Kaynaklar artifacts/backend-merged-2026-10-19/duyona-panel içindedir.
Backend güncellemesi ve gerekiyorsa route cache yenilemesinden sonra
`#` → popüler etiketler → kısmi sorgu → öneriye dokunma akışı tekrarlanmalıdır.
Bu kontrolde sunucuya kod yüklenmedi ve test gönderisi oluşturulmadı.
