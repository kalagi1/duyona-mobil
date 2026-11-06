# 028 — Yanlış bağlantı yok uyarısı

Tarih: 5 Kasım 2026
Durum: Kod ve otomatik kontroller tamamlandı; fiziksel ağ kabulü bekliyor.

## Bulgu ve davranış

Global uyarı eskiden `isConnected === false || isInternetReachable === false`
sonucunda anında gösteriliyordu. Erişilebilirlik kontrolünün başarısız veya geçici
olması, cihaz bağlantısı var olduğu halde uyarı çıkmasına neden olabiliyordu.

Yeni monitör yalnızca cihazın `isConnected === false` sonucunu esas alır. Ağ
geçişindeki kısa kopmalar için 2 saniye bekler, ardından NetInfo.fetch ile
kopmayı tekrar doğrular. Bilinmeyen durum, başarısız kontrol veya yalnızca
`isInternetReachable === false` global çevrimdışı uyarısı üretmez. Bu yaklaşım
Wi-Fi'a bağlı olup internete çıkamayan cihazı kesin çevrimdışı saymaz; o durumda
istek bazındaki bağlantı hatası gösterilir.

Arka planda bekleyen kontrol iptal edilir ve eski uyarı kaldırılır. Uygulamaya
dönüşte NetInfo.refresh ile güncel durum alınır. Eski asenkron cevapların yeni
ağ durumunu ezmesi engellenir; abonelikler ve zamanlayıcı temizlenir.

Gerçek kopmada “Cihaz ağ bağlantısı yok” ve “Tekrar dene” gösterilir. Kesin
bağlantı durumları TanStack onlineManager'a iletilir; mevcut refetchOnReconnect
ayarı bağlantı geri geldiğinde uygun sorguların devamını sağlar. Yeni otomatik
mutation tekrarları eklenmedi.

Ana sayfa ve mesajlar yükleme hataları artık sunucu zaman aşımı, 5xx, 429,
oturum/erişim ve taşıma hataları için ayrı metin kullanır. API hataları cihazı
çevrimdışı işaretlemez. Ekranların mevcut tekrar deneme kontrolleri korunur.
NetInfo içermeyen eski native build'lerde global ağ izleme atlanır.

## Doğrulama

```sh
node --test tests/device-network.test.cjs tests/messages-archive.test.cjs tests/agenda-editorial.test.cjs
```

10 ağ testi ve 8 regresyon testi başarılı. Kapsam: Wi-Fi/hücreselde başarısız
reachability kontrolü, başlangıçta bilinmeyen durum, kısa ağ geçişi, kalıcı
kopmanın tekrar doğrulanması, elle tekrar kontrol, arka plan/uygulamaya dönüş,
eski async yanıt ve temizleme, API hata sınıfları ve gerçek mesaj yükleme
fonksiyonunda zaman aşımı sonrası tekrar deneme ile toparlanma.

NetInfo/AppState ve API sınırları mocklandı; bunlar fiziksel ağ testleri değildir.
Yeni modüller ve ağ testleri lint temiz. Değiştirilen layout/home/messages
kaynaklarında TypeScript transpile ile sözdizimi kontrolü başarılı; bu tam proje
typecheck veya native bundle kontrolü değildir.

## Bekleyen cihaz kabulü

`npm run start:device` ile mevcut development build'i başlat:

1. Wi-Fi ve hücresel veride ana sayfa/mesajları yükle; yanlış global uyarı çıkmamalı.
2. Wi-Fi → hücresel geçişini tekrarla; kısa kopma kalıcı uyarı üretmemeli.
3. Tüm bağlantıları kapat; yaklaşık 2 saniye ve doğrulama sonrasında cihaz ağ
   uyarısını gör. Bağlantıyı aç veya “Tekrar dene”ye dokun; uyarı kalkmalı.
4. Bağlantıyı uygulama arka plandayken değiştir; uygulamaya dönüşte güncel durum
   alınmalı, eski uyarı kalmamalı.
5. Kontrollü test API'sinde zaman aşımı/503 üret; cihaz çevrimdışı uyarısı yerine
   ilgili ekranın sunucu hata mesajını gör. Sunucuyu düzeltip tekrar dene.

Fiziksel Wi-Fi/hücresel testleri bu oturumda yapılmadı. Canlı sunucuda kesinti
oluşturulmadı; cihaz ağ ayarları değiştirilmedi.
