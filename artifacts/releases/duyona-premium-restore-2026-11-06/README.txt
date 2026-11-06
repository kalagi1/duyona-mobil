DUYONA PREMIUM — APPLE RESTORE

1. api.duyona.com Laravel kokundeki .env dosyasinda REVENUECAT_SECRET_KEY bulunmali.
   Ayni RevenueCat projesine ait, v1 subscribers okuma yetkili gizli sunucu API anahtari kullan.
   Mobil uygulamadaki appl_ public SDK anahtari bu alan icin uygun degildir.
   Anahtari sohbetle paylasma. Bu paket anahtar veya kullanici verisi icermez.
2. Varsayilan Apple urunleri: com.duyona.premium.monthly / com.duyona.premium.yearly.
   Farkliysa .env: APPLE_PREMIUM_MONTHLY_PRODUCT_ID ve APPLE_PREMIUM_YEARLY_PRODUCT_ID.
3. RevenueCat panelinde bu urunleri Premium entitlement'ina bagla.
   Sunucu, entitlement eslemesi eksik eski satin alimlari da yalniz izin verilen
   SKU, gecerli sure ve iade edilmemis RevenueCat kaydi ile dogrular.
4. Webhook kullanilacaksa .env REVENUECAT_WEBHOOK_SECRET belirle; RevenueCat
   webhook URL: https://api.duyona.com/api/premium/revenuecat/webhook
   Authorization: Bearer <ayni webhook secret>. Webhook olmadan manuel restore calisir.
5. Kurulum (zip API dizinine yuklendikten sonra):
   cd /var/www/vhosts/duyona.com/api.duyona.com
   unzip -o duyona-premium-restore-2026-11-06.zip -d "$HOME/duyona-premium-restore-2026-11-06"
   bash "$HOME/duyona-premium-restore-2026-11-06/apply.sh"
6. Yeni mobil kodu cihaza al. Premium > Satin alimlari geri yukle.
   Sunucu onayi profil onbellegini ve rozeti gunceller. Tekrar satin alma gerekmez.

Yalniz gerekli controller, config ve iki rota kurulur; migration yoktur.
Mevcut API rota dosyasina require satiri eklenir, diger rotalar korunur.
Degisen dosyalar API disindaki duyona-ozel-yedekler dizinine yedeklenir.
Hata halinde uygulama bakimda kalabilir; hata giderilmeden artisan up calistirma.
Apple'da aktif gorunmesi tek basina bu Duyona hesabina eslestigini kanitlamaz.
Dogrulama yine olumsuzsa RevenueCat'te Duyona kullanici ID'si, ilgili satin alim,
Apple hesabi, entitlement eslemesi ve restore transfer politikasi kontrol edilmelidir.
