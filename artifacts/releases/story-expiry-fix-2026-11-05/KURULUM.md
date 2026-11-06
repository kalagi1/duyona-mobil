# Story 24 saat düzeltmesi — 5 Kasım 2026

Paketi Plesk **Ana dizin** alanına, api.duyona.com klasörünün yanına yükleyin. ZIP'i API/public dizinine açmayın.

```bash
cd ~ &&
unzip -n story-expiry-fix-2026-11-05.zip &&
bash "$HOME/story-expiry-fix-2026-11-05/install.sh" "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

Kurulum yalnız bir migration çalıştırır; stories ve story_uploads tablolarındaki expires_at sütununun otomatik güncellenmesini kaldırır. Tablolar, kullanıcılar ve medyalar silinmez. Yeni uygulama sürümü, sudo, ffprobe veya OPcache yenilemesi gerekmez; controller kodu değişmez.

Önce API dışındaki özel dizine şema tanımları ve etkilenen kayıtlar JSON olarak yedeklenir. Bilinen 109, 110 ve 111 numaralı Story'lerin kullanıcı 16, paylaşım anahtarı ve eski tarih değerleri eşleşirse yalnız expires_at alanları ilk oluşturulma anı +24 saat olarak düzeltilir. Kimlik, medya, paylaşım kaydı, created_at ve updated_at korunur. Silinmiş Story yeniden oluşturulmaz. Beklenmedik bir değer varsa işlem durur. Diğer Story'lerin mevcut süreleri değiştirilmez. Tekrar çalıştırmak süreyi yeniden başlatmaz.

Başarı çıktısı: `VERIFY OK` ve `STORY SÜRE DÜZELTMESİ TAMAM`. Bundan sonra açık hata ekranındaki **Tekrar dene** aynı paylaşımın mevcut kaydını sorgular; yeniden Story oluşturması gerekmez. İçeriği değiştirip yeni paylaşım başlatmak ayrı bir paylaşım sayılır.

Yedek: verilen özel yedek dizinindeki `story-expiry-TARIH-PID/expiry-before.json`. Şema ve hedef kayıtların eski değerlerini içerir; web üzerinden yayımlamayın. Migration geri alma işlemi hatalı ON UPDATE davranışını yeniden açmadığından otomatik rollback desteklemez. Hata halinde kurulum çıktısı ve bu yedekle hedefli inceleme yapılmalıdır.

Yerel doğrulama: MariaDB 10.4.28, explicit_defaults_for_timestamp=OFF, +03:00 oturumunda 10800 saniyelik hata üretildi; migration/onarım sonrası 86400 saniye doğrulandı. Sonraki medya/başlık ve yükleme güncellemeleri süreyi değiştirmedi. Gerçek controller ile yeni yayın 201, tekrar 200 ve aynı Story kimliği doğrulandı. Backend: 117 test/1888 assertion; mobil Story: 79 test geçti. Canlı sunucu kurulumu ve kullanıcı cihazındaki son kontrol henüz yapılmadı.
