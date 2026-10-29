# 2026-10-22 Hızlandırma (Safari/mobil yavaş açılma)
- Panel kodu (admin/psikolog/danışan/masa yöneticisi) App.jsx'ten `src/Panels.jsx`'e ayrıldı; sadece giriş yapılınca yüklenir (React.lazy).
- Ably + LiveKit `src/lib/realtimeLibs.js` ile giriş sonrası dinamik yüklenir (live binding).
- Landing JS: 2519 KB -> 645 KB (gzip 587 -> 181 KB). Açılış animasyonu 2.4sn -> 1.3sn. Google Fonts render-blocking değil.
- App.jsx'ten Panels.jsx'in kullandığı adlar `export` edildi (apiFetch, API_BASE_URL, ...). Yeni ortak bir yardımcı Panels'te kullanılacaksa App.jsx'ten export edilmeli.
- Geri dönüş: App.jsx.yedek-2026-10-22-bolme-oncesi, index.html.yedek-2026-10-22. Canlı yedekler: C:\Users\Lenovo\duyona-yedek-2026-10-22*
- Derleme için .env şart (VITE_ETBIS_*), yoksa ETBİS anahtarı boş çıkar.

## Safari açılışı — ek düzeltme
- Sabit 1,3 saniyelik LoadingSplash kaldırıldı. Menü, ana başlık ve cihaz alanı ilk render sırasında görünür; açılış animasyonlarını beklemez.
- Hero bölümünün 700/500 px bulanık ve kaydırmayla hareket eden arka plan katmanları statik radyal gradyanlarla değiştirildi. Başlık/cihaz geçişlerindeki animasyonlu blur filtreleri kaldırıldı.
- TAN Pearl fontuna `font-display: swap` eklendi.
- ETBİS QR üreticisi dinamik import ile ayrıldı; footer yaklaşınca yüklenir. WebKit/content-visibility uyumu için görünürlük gözlemi footer üzerinde yapılır. Karekod alanının ölçüleri önceden ayrılır.
- İlk JS paketi: 644,50 KB → 611,21 KB; gzip 180,81 KB → 168,67 KB.
- `npm run build` başarılı. Mevcut büyük paket uyarısı sürüyor.
- Yerel WebKit 26.5 testinde masaüstü (1440×900) ve mobil (390×844) açılışı, karekodun sonradan yüklenmesi, ilk açılışta panel/Ably/LiveKit indirilmemesi doğrulandı. Masaüstünde Mobil/Web geçişi ve giriş penceresi de doğrulandı. Chrome kontrolleri de geçti.
- Son WebKit karşılaştırmasında 3 tekrarın medyanı: başlığın tam görünür olması masaüstünde 3492 → 552 ms, mobilde 2966 → 498 ms. Yerel testte dış API/font istekleri sabit yanıtla karşılandı; bu değerler canlı site ağ performansını veya fiziksel iPhone ölçümünü temsil etmez.
- ESLint karşılaştırması: önceden var olan 184 hata ve 42 uyarı; ilk değişiklik kontrolünde sayılar ve kural dağılımı değişmedi.
- Güncel yayın çıktısı `dist/` altında. Canlı sunucuya yükleme yapılmadı.
