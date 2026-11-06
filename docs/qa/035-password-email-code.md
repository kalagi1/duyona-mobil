# 035 — Hesap değişikliklerinde e-posta kodu

Tarih: 5 Kasım 2026
Durum: Yerel mobil ve backend uygulaması/testleri tamamlandı; deploy ve gerçek
SMTP/native cihaz kabulü yapılmadı.

## Akış

Profil → E-posta ve Şifre ekranında mevcut ve yeni şifreler girilir. “Doğrulama
Kodu Gönder” kayıtlı e-postaya kod yollar. Kod girilip onaylandığında şifre
sunucuda değiştirilir. Başarı bildirimiyle yeniden giriş ekranına dönülür.
Enter/klavye yardımcı kontrolleri ve mevcut şifre görünürlük kontrolleri korunur.

E-posta değişikliği de eski kayıtlı adrese gönderilen ayrı işlem koduyla
korundu. Aksi halde profil endpoint'inden e-postayı değiştirip yeni adrese
şifre kodu göndererek ek doğrulamayı atlamak mümkündü. Genel profil güncelleme
endpoint'i artık farklı e-posta yazılmasını kabul etmez.

## Sunucu kuralları

- Authenticated endpoint: POST /api/profile/security-code. current_password,
  purpose (password/email), email işlemi için new_email gerekir. Alıcı adresi
  istemciden alınmaz; kullanıcı kaydındaki mevcut e-postadır.
- 6 haneli kod kriptografik random_int ile üretilir; veritabanında Hash::make ile
  saklanır. Kod API cevabında, logda veya e-posta konusunda bulunmaz.
- Kod 10 dakika geçerlidir. Yeniden gönderim aralığı 60 saniye, saatte en fazla
  5 başarılı gönderim ve 5 yanlış doğrulama denemesi vardır. Yeniden gönderim
  yanlış deneme sayısını sıfırlamaz. Ek route throttle: kod isteği 6/dakika,
  onay 10/dakika. Sayaçlar hesap bazında; challenge DB'de kalıcıdır.
- Kod kullanıcıya, isteği açan token/web oturumuna, mevcut e-postaya, mevcut
  parola hash'inin imzasına ve işleme bağlıdır. E-posta değişiminde hedef adrese
  de bağlıdır. Password/email kodları birbirinin yerine geçmez.
- POST /api/profile/change-password için code + current_password +
  new_password + new_password_confirmation zorunlu. Yeni şifre 8–128 karakter;
  eskiyle aynı olamaz. Eski kodsuz endpoint yolu artık kabul edilmez.
- POST /api/profile/change-email için code + current_password + new_email gerekir.
- Kullanıcı satırı kilitli transaction içinde doğrulanır, şifre/e-posta yazılır,
  kod tüketilir. Tüm access ve refresh token'ları (mevcut cihaz dahil), web
  session'ları, remember token ve eski password reset grant'leri iptal edilir.
  Token silme hatası yutulmaz: işlem geri alınır.
- SMTP başarısızsa 503 döner, önceki geçerli kod korunur; log/array/failover/
  roundrobin mailer başarı sayılmaz. Mevcut mail.password_reset_mailer kullanılır.

## Testler

Backend klasörü:
`artifacts/backend-merged-2026-10-19/duyona-panel`

```sh
php vendor/bin/phpunit tests/Feature/AccountSecurityCodeTest.php tests/Feature/ForgotPasswordEmailTest.php
```

16 test / 122 assertion başarılı. Yeni güvenlik testleri: eski endpoint ile
kod atlatma, hash saklama ve kayıtlı alıcı, yanlış kod/lockout, expiry,
cooldown/saatlik limit, session/purpose/email bağlama, güvenli e-posta değişimi,
SMTP hatası, mevcut şifre kontrolü, access+refresh+web iptali, remember ve eski
recovery grant temizliği, iptal hatasında transaction rollback.
SQLite :memory: veritabanı ve Mail::fake kullanıldı. Gerçek kullanıcı şifresi
veya canlı oturum değiştirilmedi; gerçek alıcıya e-posta gönderilmedi. Gerçek
üretim DB'sinde paralel request/load testi yapılmadı.

Mobil:

```sh
node --test tests/account-security.test.cjs tests/account-keyboard.test.cjs tests/auth-login.test.cjs
```

10 test başarılı: kod istemeden şifreyi değiştirmeme, kod temizleme/format,
şifre ve e-posta akışı, hata/expiry/rate limit mesajları, başarıda yerel oturum
kapatma ve login yönlendirmesi, şifre klavyesi ve username/email login regresyonları.
Account ekranı ve yeni test dosyası lint temiz. Yeni PHP dosyaları Pint ile
biçimlendirildi. Mobil testlerde ağ, klavye ve native sınırlar mocklandı.

## Yayınlama ve kabul

Bu çalışma yerel backend kopyasını değiştirir; canlı API'yi güncellemez.
Migration: `2026_11_05_120000_create_account_security_codes_table.php`.
Deployment sırasında yeni controller/mail/view, route değişiklikleri ve genel
profil e-posta koruması birlikte yayınlanmalı; backend'de migration çalıştırılıp
route cache yenilenmelidir. OTP zorunluluğu eski istemcilerin kodsuz şifre/e-posta
isteklerini reddeder; mobil yayın ve backend rollout birlikte planlanmalıdır.
Native dependency eklenmedi; mevcut development build kullanılabilir.

Staging kabulü: gerçek SMTP ile kod teslimi; yanlış/eski/süresi dolmuş kod;
60 sn tekrar gönderim ve 5 yanlış deneme; başka cihazın kodu kullanamaması;
başarılı değişiklikten sonra eski şifre/token/refresh/remember oturumlarının
çalışmaması ve yeni şifreyle giriş kontrol edilmeli. E-posta değişikliğinde kod
eski adrese gitmeli; farklı hedef adres veya password kodu reddedilmelidir.

Kullanılan Laravel mekanizmaları:
[Rate limiting](https://laravel.com/framework/docs/12.x/rate-limiting),
[veritabanı transaction ve kilitler](https://laravel.com/docs/12.x/queries#pessimistic-locking).
