# Stories Phase 09 — giriş kontrolü

5 Kasım 2026. Kullanıcının “Mevcut Viewer sorunlarını esas al” yanıtına göre mevcut Viewer ve son mention/profil düzeltmesi kontrol edildi. **Gate geçmedi; Phase 09 ve Phase 10 uygulanmadı.**

## Durduran bulgu

Fiziksel iPhone 13 oturumunda kullanıcı 16'nın profili, Story mention ile aynı hedefi kullanan `/appointment/detail?id=16` üzerinden açıldı. Ad, kullanıcı adı ve avatar ekran görüntüsünde mevcut; fakat kendi profili olmasına rağmen **Takip Et**, **Mesaj Gönder** ve yakın arkadaş aksiyonu görünüyordu. Bu profil sahipliği doğru belirlenmiyor.

Kaynak: `app/components/ProfileScreen.jsx`, `const isOwnProfile = forceOwnProfile || !profileId;`. Harici route'ta `profileId` bulunduğu ve `forceOwnProfile=false` olduğu için, hedef kimlik oturum kimliğiyle aynı olsa da false olur. Backend yetkisinin aşıldığı veya veri bozulduğu gösterilmiş değildir; bulgu istemci sahiplik/aksiyon ayrımıdır. Arşiv ve öne çıkanların owner yönetimi eklenmeden önce bu ayrım düzeltilip yeniden doğrulanmalıdır.

[Ekran görüntüsü](../../artifacts/qa/stories-phase09-gate/device/profile-16.png) · [ilk profil probe sonucu](../../artifacts/qa/stories-phase09-gate/profile-device.json)

İlk otomatik ad/avatar eşleşme probe'u başarısız döndü. Bu sonuç tek başına kimlik bilgilerinin yanlış olduğu şeklinde yorumlanmadı; gerçek ekran ayrıca incelenerek yukarıdaki sahiplik sorunu belirlendi. Diğer sohbetteki son mention/profil düzeltmesi test edilmiş, ancak iPhone doğrulaması yapılmamış olarak kapanmıştı. Önceki 08.2 raporunda da native fiziksel hareket/görsel kabul sınırları bulunuyor.

## Geçen kontroller

- Story modülü **125/125**; Story TypeScript ve ESLint başarılı.
- Mention/profil, gizlilik ve Story reply odaklı kontroller **13/13**.
- Yerel Story backend **20 test / 191 assertion başarılı**; izole SQLite `:memory:` ve test depolaması.
- Fiziksel iPhone oturumuyla gerçek API: protocol_version=1, interactions_version=1, audience_update=true, video_supported=true. Bu okumada feed'de yalnız kullanıcı 76'nın 108 numaralı image Story'si vardı; created_at/expires_at farkı 24 saat. Oturum sahibinin aktif Story'si bulunmuyordu.
- Kaynak incelemesinde yayımlanmış Story'leri silen zamanlanmış cleanup bulunmadı; pending upload temizleyicisi yayımlanmış yüklemeleri hariç tutuyor. Bu, canlı DB'deki harici scheduler/event'lerin denetlendiği anlamına gelmez.

## Durum

Arşiv/öne çıkan ekranı, endpoint, migration, sahte veri veya placeholder buton eklenmedi. Canlıya upload/publish/DELETE/DM/beğeni isteği gönderilmedi. Mevcut kullanıcı medyası/kayıtları değiştirilmedi. Sonraki adım: sahiplik tespitini oturum kimliğiyle doğrulayan düzeltme, kendi/başkası/hesap değişimi regresyonları ve iPhone kabulü; gate geçince Phase 09'a başlanabilir.
