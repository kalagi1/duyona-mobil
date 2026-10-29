# Duyona giriş düzeltmesi — 19 Ekim 2026

## Doğrulanan hata
Canlı POST https://api.duyona.com/public/api/login, verilen hesapla SQLSTATE[42S02] hatası verdi: duyonaapi.follows tablosu yok. Yanıt JSON yerine SQL hata metniydi. Kullanıcı modelinin otomatik takip alanları, oturum henüz kurulmamışken bile follows sorgusu çalıştırıyordu.

## Küçük canlı düzeltme paketi
login-hotfix.zip yalnız iki dosya içerir:
- app/Models/User.php: misafir bağlamında takip sorgusu çalıştırmaz. Oturumlu kullanıcı için mevcut user_follows şemasını veya eski follows şemasını destekler. İki tablo da yoksa takip alanları false olur; bu takip altyapısını kurmaz, girişin çökmesini önler.
- app/Http/Services/SmsService.php: HTTP 200 yanıtında accessToken bulunmamasını güvenle işler; sağlayıcı yanıt gövdesini loglamaz.

Canlıdaki bu dosyaları önce yedekleyin ve sürümlerini karşılaştırın. Paket içindeki dosyalar belirtilen yerel backend sürümünden üretilmiştir. Canlıda ek değişiklikler varsa tüm dosyayı ezmek yerine ilgili değişiklikleri birleştirin. Bu giriş düzeltmesi migrate gerektirmez. PHP OPcache kullanan sunucuda kontrol panelinden PHP uygulamasını yeniden başlatın. Uygulamada Giriş Yap ile tekrar deneyin.

## Yerel ek düzeltmeler
bootstrap/providers.php içindeki bulunmayan MailServiceProvider kaydı kaldırıldı; Laravel'in standart mail provider'ı korunur. Arşivdeki özel provider TLS sertifika doğrulamasını kapattığı için geri getirilmedi.
AppServiceProvider içine kullanılan api/auth/sms hız sınırlayıcıları eklendi.
Eksik beş Console/Commands dosyası, aynı routes/api.php dosyasını içeren Arşiv 2.zip arşivinden geri getirildi. Zaman çizelgesi değiştirilmedi, görevler çalıştırılmadı.

## Test
php vendor/bin/phpunit tests/Feature/LoginCompatibilityTest.php
Sonuç: 4 test, 23 doğrulama geçti. Bellek içi SQLite kullanıldı; üretim veritabanına yazılmadı. Giriş, /me, hatalı parola, güncel/eski takip şeması ve eksik SMS token yanıtı doğrulandı. Testlerde kullanıcı tarafından verilen gerçek parola saklanmadı.

## Tam backend dağıtımı henüz doğrulanmadı
Mevcut app kaynakları ile routes/api.php farklı sürümlere ait görünüyor. Statik taramada 209 benzersiz rota hedefinde eksik dosya veya metot bulundu (api-route-audit.txt). route:list halen AgreementController eksikliğinde duruyor. Arşiv 2.zip aynı API rotalarını ve daha kapsamlı uygulama kaynaklarını içeriyor. Kaynakları toplu geri yüklemeden önce sürüm tercihi gerekiyor. Bu paket bütün backend'in sorunsuz olduğunu iddia etmez.

Canlıya yükleme yapılmadı. Canlı hesapla başarılı oturum henüz doğrulanamadı; canlıdaki SQL hatasının düzeltmenin yüklenmesiyle tekrar test edilmesi gerekiyor.

## Simülatör
Mobil projede npm run start:simulator çalıştırın. Bu komut Metro'yu yalnız 127.0.0.1:8082 üzerinde açar. Kurulu com.duyonaApp uygulamasında development server http://localhost:8082 seçilmelidir. Eski Wi-Fi IP adresini kullanmayın. Simülatörde giriş ekranının açıldığı ve canlı giriş isteğinin gönderildiği doğrulandı.
