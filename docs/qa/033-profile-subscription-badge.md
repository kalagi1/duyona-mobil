# 033 — Profil abonelik rozeti

Tarih: 5 Kasım 2026
Durum: Kod ve otomatik doğrulama tamamlandı; native mağaza kabulü bekliyor.

## Bulgu ve değişiklik

Mevcut PremiumBadge kendi/başka kullanıcı profilinde zaten kullanılıyordu.
Eksikler: uzman detayları ile sosyal profil birleştirilirken abonelik alanları
alınmıyordu; kendi profiline odaklanma güncel veri getirmiyordu; bitiş tarihi
kontrolü yalnızca React render olduğunda çalışıyordu. RevenueCat durum dinleyicisi
ise yalnızca ayrı bir mağaza önbelleği yazıyordu.

- Uzman profilinde sosyal API'nin is_premium ve premium_until alanları korunur.
- Profil odaklanınca, uygulama öne gelince ve görünür/aktifken 60 saniyede bir
  profil yenilenir. Gizli ekran ve arka planda periyodik istek durur.
- Mevcut profil rozeti bitiş tarihinde yeniden değerlendirilir; uygulama öne
  geldiğinde de tarih kontrol edilir. SQL biçimli tarih iOS için T ile normalize edilir.
- Mağaza durum değişikliği sunucudaki mevcut RevenueCat doğrulamasını tetikler;
  doğrulanan sonuç profil sorgu önbelleğine ve kayıtlı kullanıcıya yansır.
  SDK bildirimi tek başına rozet vermez. Hesap değiştiğinde eski bildirimin yeni
  hesabın profiline yazılması engellenir.
- Dış profil yenilenemezse o profil korunur; giriş yapan kullanıcının verisi dış
  profil için yedek olarak kullanılmaz.

## Doğrulama

```sh
node --test tests/profile-premium-badge.test.cjs tests/premium-subscription.test.cjs
```

19 test geçti. Kendi profili, başka normal kullanıcı, başka uzman profilinde
aktif/pasif/süresi geçmiş/yenilenmiş durumlar gerçek profil yükleme fonksiyonu
ve rozet bileşeniyle kontrol edildi. Bitiş zamanlayıcısı, uygulamaya dönüş,
odaklanma, gizli ekranda durma, mağaza yenileme/sona erme bildirimi, doğrulama
hatası, yanlış hesabı güncellememe ve dış profil hatası kapsandı. Önceki satın
alma/geri yükleme testleri de geçti.

PremiumBadge, yeni yenileme modülü, abonelik servisleri ve testlerin lint
kontrolü temiz. ProfileScreen sözdizimi kontrolü başarılı. Tam proje lint/typecheck
ve native bundle çalıştırılmadı. Ağ/SDK ve zamanlayıcılar testlerde mocklandı;
gerçek abonelik satın alınmadı veya değiştirilmedi.

## Bekleyen cihaz/sunucu kabulü

Mevcut development build ile `npm run start:device` çalıştır:

1. Aktif, pasif ve süresi geçmiş test hesaplarının kendi profilini ve başka
   hesaptan profilini aç; mevcut PREMIUM rozetini karşılaştır.
2. Test hesabında sandbox aboneliğini yenile. Kendi profilinde sunucu doğrulaması
   sonrasında, başka kullanıcı profilinde odaklanma veya en geç sonraki 60 saniyelik
   görünür ekran yenilemesinde yeni durumu kontrol et.
3. Açık profilde bilinen bitiş saatini bekle; sunucu yenilenmiş durumu döndürmüyorsa
   rozet kalkmalı. Uygulamayı arka plana alıp geri gelerek de kontrol et.
4. Doğrulama sunucusuna erişilemediğinde rozetin sahte biçimde aktif olmadığını;
   hesap değişiminde önceki hesabın bildiriminin yeni hesabı değiştirmediğini doğrula.

Fiziksel cihaz/App Store sandbox/Google Play ve canlı backend uçtan uca kabulü
bu oturumda yapılmadı. Başkalarının güncel üyelik görünümü API'nin doğru abonelik
alanlarını döndürmesine bağlıdır; bu çalışma sunucuya deploy yapmaz.
