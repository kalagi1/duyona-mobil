# API toplu paket kontrolü — 5 Kasım 2026

## Kapsam

Ortak backend kaynak klasöründeki 504 çalışma zamanı dosyasının SHA256 ile sabitlenmiş kopyası. Son aktif Duyona sohbetlerindeki backend işleri kaynaklarla karşılaştırıldı: hesap güvenliği/e-posta kodu, favori oda yöneticileri, hashtag önerileri, kişi etiketleme, repost/alıntılama izni, yorumlar, grup DM, bildirimler, rezervasyon/oda işleri ve yeni Story yayınlama protokolü. Geçmiş arşivler güncel dosyaların üzerine topluca açılmadı. Mobil uygulama kaynakları sunucu paketine dahil değildir.

## Birleştirme sırasında bulunan ve giderilen kayıplar

- Eski, testli `grantRoomManager` ve `trackOpen` metotları rotalarda mevcutken controller'lardan kaybolmuştu; geri birleştirildi.
- Bildirim izinleri/tekrar gönderim politikası ve açık sohbet cihazına push göndermeme kontrolü korunacak şekilde geri birleştirildi.
- Silinmiş sohbet geçmişinin yeniden görünmesini engelleyen mesaj sınırı yeniden eklendi; yeni grup/yanıt/okundu akışları korundu.
- Video gönderisinin mevcut `video_path` alanına ek olarak eski istemcilerin beklediği `media` koleksiyonunda da dönmesi sağlandı; dosya ikinci kez yüklenmez.
- Kullanıcının yorum silme eylemindeki görsel temizliği, başarısız yorum kaydının dosya temizliği ve fotoğraf bildirimi metni geri birleştirildi. Kurulum hiçbir kullanıcı yorumunu/medyasını silmez.
- Veri silen katalog migration'ının açık izin koruması geri eklendi. Bu migration ve varsayılan seans ücretini değiştiren migration kurulum listesinin dışında bırakıldı.
- Eski test düzenekleri yeni tablo/sütunlara ve e-posta kodlu parola kuralına uyarlandı. Gerçek iş kuralları testleri geçsin diye devre dışı bırakılmadı.

## Sonuçlar

- PHP 8.2.4, bellek içi SQLite, gerçek dış servise gönderim yapmayan test ortamı: **114 test / 1.856 doğrulama başarılı**.
- Story testleri gerçek MP4 dosyası çözümleme, kapak, özel depolama, tekrar deneme, yetki/gizlilik, yakın arkadaş değişikliği, süre sonu ve silinmiş yayını tekrar oluşturmama senaryolarını içerir.
- Paket içindeki **501 PHP dosyası** (kurulum yardımcısı dahil) sözdizimi kontrolünden geçti; Bash kurulum betiği sözdizimi temiz.
- Kurulumun yanlış dizin, geçersiz mod, değiştirilmiş paket ve sembolik bağlantı hedefinde durması; migration izin listesi ve hassas dosya dışlamaları: **6 kontrol başarılı**. Bu kontroller canlı DB'ye bağlanmadı.
- Kaynak dosyalarına yaygın gizli anahtar/sertifika desenleri taraması uygulandı; eşleşme bulunmadı. `.env`, SQLite/SQL dosyaları, log/cache, özel medya, eski arşivler ve vendor ZIP dışında.
- 24 migration yalnız açık listeyle çalıştırılır. Eski migration geçmişi eksikse veya yeni migration'ın tablosu/sütunu kayıtsız biçimde zaten varsa kurulum durur.

## Henüz doğrulanmayanlar

Bu ZIP canlıya yüklenmedi; canlı MySQL üzerinde migration, yedek geri yükleme ve uçtan uca dağıtım provası yapılmadı. Kurulumun `check` adımı gerçek sunucuda çalıştırılmalı. PHP web ayarları, ffprobe, Composer, dump izinleri, disk kapasitesi ve eski migration geçmişi sunucuda doğrulanacak.

Canlı backend'in son telefon kontrolünde `GET /stories/publishing-capabilities` 405 dönüyordu. Backend deploy olmadan mobil Phase 07 tamamlanmış değildir. Test hesabıyla gerçek yayın, kesinti sonrası tekrar deneme ve ana sayfa güncelleme kabulü henüz yapılmadı. GIPHY anahtarı eksik; Android export/paylaşım kapalı kalmalı. Phase 08 yapılmadı.

Eski, public URL ile sunulmuş Story medyalarının taşınması bu kurulum tarafından yapılmaz; yeni yayınların özel depolama kuralları eski public dosyaları geriye dönük kapattığını iddia etmez.

Kurulum ayrıntıları ve kaynak belgeler: [KURULUM.md](KURULUM.md). Dosya listesi/hashi: `manifest.json`; çalıştırılacak migration'lar: `migrations.txt`.
