# Repost güncellemesi — 22 Ekim 2026

Bu ZIP, 19 Ekim'de hazırlanan birleşmiş backend sürümüne ek güncellemedir. Başka bir canlı kaynak sürümünde controller dosyalarını karşılaştırarak birleştirin. Kaynak değişiklikleri ../backend-merged-2026-10-19/duyona-panel içindedir. Eski 19 Ekim ZIP'i bu özelliği içermez.

## Kurulum
Kaynak/DB yedeği alın, önce staging'de deneyin. Yeni migration dosyasını yükleyip yalnız şu migration'ı çalıştırın:

```sh
php artisan migrate --force --path=database/migrations/2026_10_22_120000_create_post_reposts_table.php
```

Ardından ZIP'teki app ve routes dosyalarını aynı yollara aktarın:

```sh
composer dump-autoload --no-dev --optimize
php artisan route:clear
```

Mobil kaynak da güncellendi. Eski build 37 bu özelliği içermez; mağaza için yeni build gerekir. Eski backend yanıtlarında repost alanları yoksa düğme gösterilmez. Canlıya deploy veya gerçek hesapta repost yapılmadı.

## Davranış
- PUT /api/posts/{post}/repost ekler; DELETE aynı yol geri alır.
- Tek kullanıcı/gönderi kaydı; tekrar istekler kopya oluşturmaz.
- Orijinal gönderi ve yazar korunur; beğeni/yorumlar kopyalanmaz.
- Repost takipçilerin akışına ve kullanıcının profiline girer. Akış tek orijinal gönderi gösterir; ilgili en son yeniden paylaşan kişi ve yeniden paylaşım tarihi kullanılır.
- Gizli, anonim, arşivli ve özel psikolog topluluğu gönderileri yeniden paylaşılamaz. Engelleme/gizleme kuralları korunur. Gizlilik sonradan değişirse repost görünmez. Orijinal gönderi silinirse repost kayıtları da silinir.
- Geri alma yalnız kullanıcının kendi kaydını kaldırır. Açık ekranlarda sayaç/durum güncellenir ve profil yenilenir.

## Kontroller
PHPUnit: 19 test, 858 doğrulama geçti. Kimlik doğrulama, idempotency, sahiplik, gizlilik, engelleme, gizleme, sıralama, sayfalama, orijinal detay erişimi ve silme kontrol edildi. Değişen JS/JSX dosyaları Babel parser kontrolünden geçti. iOS export disk doluluğu (ENOSPC) nedeniyle tamamlanamadı; cihazda uçtan uca görsel doğrulama henüz yapılmadı.
