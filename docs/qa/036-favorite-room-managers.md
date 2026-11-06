# 036 — Favori Masa Yöneticileri

Tarih: 5 Kasım 2026
Durum: Yerel mobil/backend uygulaması ve otomatik testler tamamlandı.
Canlı backend deploy/migration ve fiziksel cihaz kabulü yapılmadı.

## Davranış

Profil menüsündeki Favori Masa Yöneticileri artık yalnızca eski cihaz listesini
göstermek yerine tüm aktif yöneticileri sunucudan yükler. Fotoğraf (yoksa ad
başharfleri), isim ve kullanıcı adı sunulur. İsim/kullanıcı adı araması Türkçe
harf dönüşümüyle çalışır. Tümü/Favoriler filtreleri ve 44 pt ekle/çıkar kontrolü
vardır. Satırdan mevcut profil rotası açılır. Liste FlatList ile kaydırılır;
pull-to-refresh ve hata/tekrar deneme durumları bulunur.

“Aktif yönetici” tanımı RoomController::canCreateRoom ile aynı yetki kuralını
kullanır: admin veya masa yönetici adaylığı onaylı + masa eğitimi sertifikalı
kullanıcı. Yasaklı, devam eden askıya alınmış ve silinmiş hesaplar gösterilmez.
Süresi bitmiş askıya alma aktifliği engellemez. Online olma şartı aranmaz.

API 50'lik sayfalar döndürür; istemci tüm sayfaları tamamlayarak arama/favoriler
filtresinin bütün listeyi kapsamasını sağlar. 55 yöneticili iki sayfa test edildi.

Favoriler DB'de user_id + manager_id ile saklanır; aynı isimli kişiler ayrılır.
Tekrarlanan ekleme/silme idempotenttir. Yeni giriş/token sonrası tercihler kalır;
başka hesap aynı tercihi göremez/değiştiremez. Pasif yöneticinin tercihi silinmez,
böylece yeniden aktif olursa korunur; pasif kaydın kaldırılması API'de mümkündür.

Canlı oda favori butonu ve oda sıralamasının favori ID'leri de aynı API'ye bağlandı.
Kaydetme başarısızsa ekranda sahte başarı gösterilmez. Başarılı kaydetme olayları
aynı oturumdaki ekranları günceller; olay alıcısı hesap ID'sini kontrol eder.

## Eski yerel veriler

Önceki @duyona_favorite_managers kaydı hesap kimliği olmadan yönetici adları
saklıyordu. Bu veri silinmedi. Hangi hesaba ait olduğu ve aynı isimli yöneticinin
hangisi olduğu güvenilir biçimde belirlenemediğinden otomatik hesaba aktarılmadı.
Eski cihaz favorileri yeni listeden yeniden seçilmelidir; yeni seçimler hesapta
saklanır. Eski global anahtar yeni ekranlar tarafından okunmaz/yazılmaz.

## API ve rollout

Yerel backend: artifacts/backend-merged-2026-10-19/duyona-panel.

- GET /api/room-managers?page=1 (favorites_only=1 desteklenir).
- PUT /api/room-managers/{id}/favorite.
- DELETE /api/room-managers/{id}/favorite.

Üçü de authenticated/check.status grubundadır. İstemci başka kullanıcı ID'si
vererek tercih sahibini seçemez; sunucu oturum kullanıcısını esas alır.
Migration: 2026_11_05_130000_create_favorite_room_managers_table.php.
Yeni controller, migration ve route değişiklikleri backend'e mobil sürümle
birlikte yayınlanmalı. Canlı migration/deploy yapılmadı. Yeni native modül yok.

## Testler

```sh
# Backend klasöründe, SQLite :memory: ile
php vendor/bin/phpunit tests/Feature/FavoriteRoomManagerTest.php

# Mobil repo kökünde
node --test tests/favorite-managers.test.cjs tests/room-discovery-render.test.cjs tests/room-discovery.test.mjs
```

5 backend testi / 42 assertion ve 14 mobil/regresyon testi başarılı.
Kapsam: aktif/uygun yöneticiler, fotoğraf/isim, tüm sayfalar, yeniden girişte
kalıcılık, hesap ayrımı, idempotent ekle/çıkar, pasif yöneticiler, auth kontrolü;
istemcide Türkçe arama, filtreler, aynı isim/farklı ID, profil navigasyonu,
fotoğraf, doğrulanmış kaydetme, hata ve eski hesap olayını yok sayma. Oda keşfi ve
katılma/reservasyon görünümü regresyonları geçti. Gerçek oturumlarla canlı API
kullanılmadı; mobil ağ/native sınırları mocklandı.

Yeni ekran, servis ve yeni test lint temiz. Rooms/LiveRoomExperience sözdizimi
kontrolü geçti; tam proje typecheck/native bundle çalıştırılmadı. Mevcut oda
render test dosyasında değişmeyen Header.IconButton için react/display-name lint
hatası devam ediyor. Yeni PHP dosyaları Pint ile biçimlendirildi.

## Bekleyen cihaz kabulü

Backend staging yayını sonrası mevcut development build için npm run start:device.
Profil → menü → Favori Masa Yöneticileri. Tümü'nde yöneticileri, görselleri ve
arama sonuçlarını kontrol et; ekle/çıkar ardından Favoriler filtresini aç.
Çıkış/giriş yapınca ve başka cihazda aynı hesapla tercihin korunmasını doğrula.
Başka hesaba geçince favorilerin ayrılmasını; canlı oda profil kartından değişen
favorinin bu listeye ve oda sıralamasına yansımasını kontrol et.
