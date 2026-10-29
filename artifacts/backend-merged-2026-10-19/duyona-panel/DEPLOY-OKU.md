# Birleşmiş Duyona backend — 19 Ekim 2026

## Kapsam
Mevcut duyona-panel kaynak yedeği: ../before-merge-source.zip. Orijinal klasör değiştirilmedi.
Temel kaynak: mevcut API rotalarıyla eşleşen Arşiv 2.zip uygulama kodu ve migration geçmişi.
Güncelleme: duyona-backend-FIYAT-GECMISI-2026-10-10 yeni dosyaları ve referans değişiklikleri.
Eksik route metotları tamamlandı; şifre değiştirme mevcut parolayı doğrular.
Güncel User modeli eski follows accessor sorgularını içermez; bu nedenle giriş eksik follows tablosuna bağlı değildir. SMS accessToken yanıt kontrolü korundu.
Eksik MailServiceProvider kaydı kaldırıldı; arşivdeki TLS doğrulamasını kapatan özel mail provider kullanılmadı.
Kimlik doğrulamasız /run-migrations rotası paketten çıkarıldı. Migration yalnız sunucu terminali/hosting Laravel konsolundan çalıştırılmalı.

## Doğrulama
- 11 test, 793 doğrulama geçti.
- 425 PHP dosyasının sözdizimi kontrolü geçti.
- Kayıtlı controller rotalarının sınıf/metot kontrolleri geçti.
- Bellek içi SQLite üzerinde altı Ekim migration'ı ve 75 hizmet alanı kataloğu test edildi.
- Giriş, /me, token yenileme, yanlış parola, yasaklı hesap, fiyat geçmişi, çalışma saatleri, parola değişimi, SMS hatası ve yıkıcı migration koruması test edildi.
- Canlı MySQL veritabanı, ödeme sağlayıcıları, SMS gönderimi ve canlı hesapla giriş bu sürümle henüz doğrulanmadı.
- Eski migration setinde rooms tablosunu başlangıçta oluşturan migration yok. Bu paket mevcut veritabanının yükseltilmesi içindir; sıfırdan migrate veya migrate:fresh kullanmayın.

## Yükleme
1. Canlı dosyaların ve MySQL veritabanının yedeğini alın. Önce canlı DB'nin ayrı staging kopyasında deneyin.
2. Ayrı bir release klasöründe mevcut backend'in kopyasını oluşturun. Bu paketteki app ve database/migrations klasörlerini bu kopyada bütün olarak değiştirin; yalnız üzerine ekleme yapmayın. Eski sürümün çakışan migration'ları aksi halde kalır. Bunlar kaynak yedeğinde ve legacy-migrations-review klasöründe korunmuştur. Veritabanının migrations tablosunu silmeyin/değiştirmeyin.
3. Paketin diğer dosyalarını aynı yollara aktarın. Mevcut .env, APP_KEY, storage, yüklenmiş dosyalar, public statik varlıklar ve storage bağlantısını koruyun. Paket bunları içermez. Önceki login-hotfix.zip dosyasını bu birleşmiş sürümün üstüne yüklemeyin.
4. Release klasöründe:

```sh
composer install --no-dev --prefer-dist --optimize-autoloader
php artisan config:clear
php artisan route:clear
php scripts/deployment-check.php
```

Kontrol STOP verirse yayına geçmeyin. Komut temel tablo/sütunları, önceki migration kayıtlarını ve rota hedeflerini denetler; veri değiştirmez. Eksik geçmişi kayıt ekleyerek sahte biçimde tamamlamayın; canlı şema ile kaynak geçmişini karşılaştırın. Bu kontrolün geçmesi tüm iş akışlarının test edildiği anlamına gelmez.

5. Kontrol geçtikten sonra ilk beş ek migration'ı tek tek çalıştırın:

```sh
php artisan migrate --force --path=database/migrations/2026_10_10_120000_create_session_price_histories_table.php
php artisan migrate --force --path=database/migrations/2026_10_10_130000_add_psychologist_approved_at_to_users_table.php
php artisan migrate --force --path=database/migrations/2026_10_10_140000_create_user_memberships_and_awards_tables.php
php artisan migrate --force --path=database/migrations/2026_10_10_150000_add_category_to_service_areas_and_seed_catalog.php
php artisan migrate --force --path=database/migrations/2026_10_10_160000_create_psychologist_tests_tables.php
```

6. Son migration isteğe bağlı ve VERİ SİLER: eski katalogda karşılığı olmayan hizmet alanları ve psikolog seçimleri kaybolur. Önce DB yedeğini ve seçimlerin sayısını doğrulayın. Kararı verirseniz config cache temizken yalnız bu komutta açık izin kullanın:

```sh
DUYONA_ALLOW_SERVICE_AREA_RESET=true php artisan migrate --force --path=database/migrations/2026_10_10_170000_reset_service_areas_to_catalog.php
```

Bu tercih olmadan son migration hata vererek durur. İlk beş migration ile alanların korunarak kategorilendirilmesi kullanılabilir. Son migration'ın rollback'i silinen verileri geri getirmez.

7. Hosting üzerinden PHP/OPcache'i yenileyin. Release'i etkinleştirmeden önce giriş, /api/me, fiyat geçmişi, üyelikler/ödüller, psikolog testleri ve randevu saatlerini staging'de deneyin. Canlı yayın sonrası mobil uygulamadan tekrar giriş doğrulayın.

## Ödeme ve komisyon davranışı
10 Ekim paketindeki kademeli komisyon, bağış bakiyesi ve otomatik seans ödemesi değişiklikleri dahil edildi. PayTR yetkilendirmesi/sunucu ayarları burada değiştirilmedi; gerçek para aktarımı testi yapılmadı. Yayına geçmeden önce bu akışlar staging üzerinde ayrıca kontrol edilmeli.

## Geri dönüş
Dosyaları release yedeğinden döndürün. Veritabanı geri dönüşü gerektiğinde yedek geri yükleme planını kullanın; migrate:fresh veya toplu rollback çalıştırmayın. Gizli ayarlar ve üretim verisi pakete eklenmedi.
