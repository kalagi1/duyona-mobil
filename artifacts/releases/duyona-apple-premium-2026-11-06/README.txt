DUYONA PREMIUM — REVENUECAT OLMADAN APPLE DOGRULAMASI

Gerekenler: PHP 8.2+, OpenSSL PHP uzantisi + openssl komutu, mevcut Laravel vendor,
Apple App Store Server API erisimi ve mevcut Duyona App Store Connect hesabi.
RevenueCat hesabi veya anahtari gerekmez. Mobil uygulama guncellemesi de gerekir.
Bu paket .p8, parola, token, .env veya kullanici verisi icermez.

1. APPLE ANAHTARLARI
App Store Connect > Users and Access (Kullanicilar ve Erisim) > Integrations >
In-App Purchase: In-App Purchase anahtari olustur/indir. Key ID ve Issuer ID'yi al.
Bu bolumu gormuyorsan Account Holder/Admin yetkili Apple hesabina ihtiyacin var.
Apple belgesi: https://developer.apple.com/documentation/appstoreserverapi/creating-api-keys-to-authorize-api-requests

.p8 dosyasini API/web kokunun DISINA yukle, ornek:
/var/www/vhosts/duyona.com/duyona-ozel-yedekler/apple/AuthKey_KEYID.p8
Dizini 700, dosyayi 600 yap. .p8 dosyasini sohbetle paylasma.
API .env dosyasina (gercek degerlerinle) ekle:
APPLE_BUNDLE_ID=com.duyonaPsyApp
APPLE_IAP_ISSUER_ID=APPLE_ISSUER_ID
APPLE_IAP_KEY_ID=APPLE_KEY_ID
APPLE_IAP_PRIVATE_KEY_PATH=/var/www/vhosts/duyona.com/duyona-ozel-yedekler/apple/AuthKey_KEYID.p8
APPLE_IAP_ALLOW_SANDBOX=false

Mevcut urunler:
APPLE_PREMIUM_MONTHLY_PRODUCT_ID=com.duyona.premium.monthly
APPLE_PREMIUM_YEARLY_PRODUCT_ID=com.duyona.premium.yearly
Farkli urun ID'leri kullaniyorsan mobil ayarlar ile sunucu ayarlari ayni olmali.
TestFlight/Sandbox kabul testi icin APPLE_IAP_ALLOW_SANDBOX=true gerekir.
Bu ayar gercek sunucuda sandbox islemlerinin de erisim acmasina izin verir;
yalniz test gerektiginde ac, normal canli kullanim icin false kullan.
Xcode/yerel StoreKit test belgeleri sunucuda kabul edilmez.

2. KURULUM
cd /var/www/vhosts/duyona.com/api.duyona.com
unzip -o duyona-apple-premium-2026-11-06.zip -d "$HOME/duyona-apple-premium-2026-11-06"
bash "$HOME/duyona-apple-premium-2026-11-06/apply.sh"

Yalniz bu paketin ekleyici migration'i calisir. Diger bekleyen migration'lara dokunulmaz.
Degisen dosyalar + .env API disinda 700/600 izinleriyle yedeklenir.
Herhangi bir hata sonrasi uygulama bakimda kalabilir; hatayi gidermeden acma.
Tekrar kurulumda rota/scheduler ve eski satin alim gecis tarihi tekrar eklenmez.
Kontrol icin: bash "$HOME/duyona-apple-premium-2026-11-06/apply.sh" /var/www/vhosts/duyona.com/api.duyona.com --check
On kontrol Apple anahtarinin bicimini dogrular; canli Apple API erisimini kanitlamaz.

3. APPLE BILDIRIMLERI + SCHEDULER
App Store Connect > uygulama > App Information > App Store Server Notifications:
Production ve gerekliyse Sandbox URL: https://api.duyona.com/api/premium/apple/notifications
Version 2 kullan. Apple'in TEST bildirimini gondererek kontrol et.
Imzali bildirimler yenileme/iade/sure dolma sonrasi Apple'dan guncel durumu yeniden sorgular.
Ayrica premium:refresh-apple her 15 dakikada bilinen aktif abonelikleri kontrol eder.
Mevcut Laravel scheduler cronun calisiyorsa yeni bir cron EKLEME.
Yoksa yalniz Apple icin Plesk zamanlanmis gorev ekleyebilirsin (15 dakikada bir):
/opt/plesk/php/8.2/bin/php /var/www/vhosts/duyona.com/api.duyona.com/artisan premium:refresh-apple
Bu gorev mevcut diger cron islerini degistirmez. Her iki yontemi ayni anda ekleme.

4. MOBIL UYGULAMA VE MEVCUT ODEMELER
Guncellenen mobil kodu cihaza al (dagitim yontemine gore yeni build/uygun OTA gerekir).
Premium > Satin alimlari geri yukle. Tekrar odeme yapma.
Apple imzali mevcut satin alimlar, gecerli sure/urun ve guncel Apple sunucu onayi ile acilir.
Gecisten onceki belgeler ilk dogrulanan Duyona hesabina bir kez baglanir.
Ayni orijinal Apple aboneligi ikinci Duyona hesabina tasinamaz.
Yeni alimlarda server-issued appAccountToken kullanilir.
Rozet yalniz backend onayi sonrasi, profildeki gercek is_premium/premium_until ile gorunur.

5. KONTROL
curl -fSs --max-time 15 https://api.duyona.com/up
php artisan route:list --path=premium/apple
php artisan schedule:list
php artisan premium:refresh-apple
Gercek alim/restore, hesap degisimi, iptal/yenileme/iade ve fiziksel cihaz kabul testi sana aittir.
Bu paket senin canli Apple hesabin veya sunucunda calistirilmadi.

Sertifika: Apple Root CA G3, Apple'in resmi PKI kaynagindan alinmistir.
https://www.apple.com/certificateauthority/AppleRootCA-G3.cer
SHA256: 63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179
Kok sertifika, zincir, Apple OID'leri, ES256 imzasi, uygulama/urun/ortam ve
Apple sunucusunun guncel abonelik durumu kontrol edilir. Ek PHP paketi kurulmaz.
