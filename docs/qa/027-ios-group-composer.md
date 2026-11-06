# 027 — iOS grup mesajı giriş alanı

Tarih: 5 Kasım 2026
Durum: Düzenleme ve otomatik kontroller tamamlandı; native iOS kabulü bekliyor.

## Bulgular ve değişiklik

Mesaj alanı `multiline={false}`, 44 pt sabit yükseklik ve 52 pt sabit araç
çubuğuyla çalışıyordu. Uzun metinde büyüme mümkün değildi. Önceden bildirilen
native yarım görünme sorunu bu oturumda fiziksel cihazda yeniden üretilemedi.

`MessageComposerInput` native içerik ölçümüne göre büyüyor; ekran yüksekliğine
bağlı üst sınırda (en fazla 148 pt) metin içinde kaydırma açılıyor. Büyük yazı
ayarında asgari yükseklik artırılıyor. Taslak boşaldığında yükseklik küçülüyor.
Enter yeni satır ekliyor, ayrı gönder butonu mesajı gönderiyor. Araç çubuğu sabit
yükseklik yerine içeriğe uyuyor; giriş bölümünün flex ile sıkışması engellendi.
Mevcut iOS KeyboardAvoidingView ve klavye durumuna göre alt güvenli alan boşluğu
korundu. Ortak bileşen grup ve birebir sohbetlerde kullanılıyor; fotoğraf, ses
kaydı, yanıt ve mevcut gönderim akışları korunuyor.

## Testler

```sh
node --test tests/message-composer.test.cjs tests/group-notifications.test.cjs tests/group-message-sender.test.cjs
```

14 test geçti. Yeni 5 test, 568/844 pt ekran yüksekliği ve 1x/2x yazı ölçeğinde
büyüme/sınır/kaydırma/küçülme, iOS klavye olaylarını üç kez aç-kapatma, taslağın
korunması, grup ve birebir sohbetlerde uzun çok satırlı metni kayıpsız gönderme,
başarılı gönderim sonrası temizleme ve hatalı gönderimi yeniden deneme için
korumayı kapsıyor. Native UI, klavye olayları ve ağ sınırları mocklanıyor;
otomatik sonuçlar gerçek klavye geometrisi veya dokunma kabulü anlamına gelmez.

Yeni bileşen, yeni testler ve güncellenen bildirim test dosyası lint temiz.

## Bekleyen iPhone kabulü

Bu oturumda erişilebilir açık iOS simülatörü/telefon bulunmadığından kabul
bekliyor. Kullanıcı mesajları veya canlı sohbet verileri test amacıyla değiştirilmedi.

`npm run start:device` ile mevcut development build'i çalıştır:

1. Mesajlar → grup sohbeti → Mesaj alanına dokun. Girişin ve gönder butonunun
   klavyenin üstünde tamamen göründüğünü kontrol et.
2. Klavyeyi üç kez aç/kapat; sohbeti sürükleyerek interaktif kapatmayı da dene.
   Taslağın korunmasını, boşluk ve kırpılma oluşmamasını doğrula.
3. En az 10 satır Türkçe metin yaz/yapıştır. Alanın büyüyüp sonra kendi içinde
   kaymasını; en baştaki ve en sondaki metne imleçle erişilebilmesini kontrol et.
4. Enter ile yeni satır ekle. Gönder butonuna ilk dokunuşta metnin tam gönderildiğini,
   taslağın temizlendiğini, alanın küçüldüğünü ve klavyenin açık kaldığını doğrula.
5. Küçük iPhone ekranı, büyük yazı ayarı, fotoğraf eki ve yanıt önizlemesiyle tekrarla.
   Birebir sohbet için de temel gönderme kontrolünü yap.

Bu adımlar doğrulanmadan kayıt “iOS kabulü tamamlandı” olarak kapatılmamalı.
