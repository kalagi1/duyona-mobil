# Duyona Stories toplu backend paketi

Stories paylaşım protokolü, JPEG/MP4 doğrulaması (ffprobe/getID3), yetkili medya, gizlilik/yakın arkadaş kontrolleri, görüntüleyenler/beğeni/şikâyet, Viewer 08.2 metadata ve hedef kitle güncellemeleri tek pakettedir. Son Story kaynakları ve gereken üç hedef migration içerilir. Önceden uygulanmış migration tekrar uygulanmaz; başka bekleyen migration çalıştırılmaz. Mobil kaynak/binary kurulumu bu sunucu paketine dahil değildir; mevcut geliştirme uygulamasında Reload yapılır.

ZIP'i Plesk **Ana dizin** alanına yükleyin, API/public içine açmayın.

```bash
cd ~ &&
unzip -n duyona-stories-toplu-2026-11-05.zip &&
bash "$HOME/duyona-stories-toplu-2026-11-05/install.sh" "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler"
```

Başarı: **DUYONA STORIES TOPLU KURULUM TAMAM.**

Kurulum önce SHA256 ve bilinen eski/yeni sunucu dosyalarını kontrol eder. Beklenmeyen dosyada STOP verir; zorlamayın. Değişecek kaynaklar, şema ve hedef süre kayıtları API dışındaki özel dizine yedeklenir. Bakım modunda kaynaklar ve yalnız hedef migration'lar uygulanır. Kullanıcı veya medya silinmez; .env/vendor değiştirilmez ve Composer kurulumu yapılmaz. Mevcut aktif Stories backend kurulumu gereklidir.

Bilinen süre olayı için 109–112 kayıtları; kullanıcı 16, orijinal created_at, paylaşım anahtarı ve gözlenen eski expires_at eşleşirse oluşturulma +24 saat yapılır. Zaten doğru kayıt değişmez; silinmiş kayıt yeniden oluşturulmaz. 112 dahil herhangi bir beklenmeyen değer varsa durur. Diğer kayıtlar topluca değiştirilmez. Yedek expiry-before.json içine alınır. Bu hedefli onarım yeni bir paylaşım oluşturmaz veya süreyi kurulum anından başlatmaz.

İsteğe bağlı yalnız dosya kontrolü:

```bash
bash "$HOME/duyona-stories-toplu-2026-11-05/install.sh" "$HOME/api.duyona.com" "$HOME/duyona-ozel-yedekler" check
```

Hata halinde STOP çıktısını ve yedek yolunu paylaşın. Otomatik DB rollback/fresh çalıştırmayın. Web OPcache timestamp denetimi kapalıysa Plesk'ten PHP-FPM yeniden başlatılmalıdır. CLI cache temizliği web OPcache'i yenilemiş sayılmaz.

Kurulumdan sonra uygulamayı Reload yapın. Etiketli yeni Story paylaşarak profil/konum/link hedeflerini sınayın; eski baked medyadan etiket hedefi üretilemez. Yeni capability interactions_version=1 ve audience_update=true olmalıdır. Silme onayını ve yakın arkadaş görünürlüğünü test edin. Phase 09 içerilmez.
