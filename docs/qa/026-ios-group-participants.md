# 026 — iOS grup katılımcıları

Tarih: 5 Kasım 2026
Durum: Otomatik kontroller geçti; native iOS kaydırma kabulü bekliyor.

## İnceleme ve değişiklik

Grup sohbetinin başlığı `/messages/group-detail` ekranını açıyor. Bu ekran
`group.members` dizisinin tamamını tek ScrollView içinde gösteriyor; ilk altı
üyeye indirgeme bulunmadı. Yerel backend kaynaklarındaki `groupDetails` de
katılımcıları limitsiz `get()` ile alıyor. Canlı sunucu yanıtı doğrulanmadı.

Kaydırma alanına açık `flex: 1` verildi. Son satırın iOS ana ekran göstergesi
altında kalmaması için alt boşluk güvenli alan inset'ine bağlandı. Katılımcı
sayısı ve profil açma butonlarının erişilebilirlik etiketleri netleştirildi.
Önceki 10 kişiden yalnızca 6 kişinin görünmesi native ortamda yeniden üretilemedi;
bu değişiklik doğrulanmış kök neden düzeltmesi olarak değerlendirilmemeli.

## Otomatik doğrulama

Komut:

```sh
node --test tests/group-participant-list.test.cjs tests/group-member-avatar.test.cjs tests/group-message-sender.test.cjs tests/messages-archive.test.cjs
```

20 test başarılı. Yeni 9 testte native sınırlar mocklandı ve iOS platformu seçildi:
6, 10, 25 ve 50 üyeli gruplar yönetici/normal üye olarak kontrol edildi; tüm
üyelerin ve avatarlarının JSX'te bulunması, son kişinin profil rotası, yönetici
yetkisi, onay sonrası son üyeyi çıkarma ve liste güncellemesi doğrulandı.
Bunlar fiziksel kaydırma veya native layout testleri değildir.

Test dosyası lint temiz. Grup ekranındaki değişmeyen yükleme effect'inde mevcut
`react-hooks/set-state-in-effect` hatası ve `exhaustive-deps` uyarısı devam ediyor.

## Bekleyen native kabul

Bu oturumda açık iOS simülatörü bulunmadı; Simulator UI erişimi zaman aşımına
uğradı. Gerçek kullanıcı grupları veya katılımcı verileri değiştirilmedi.

Development build'i `npm run start:device` ile başlatıp iPhone'da uygulamayı aç:

1. Mesajlar → grup sohbeti → üstteki grup adı → Grup bilgisi.
2. 6, 10 ve 10'dan fazla üyeli gruplarda görünen katılımcı sayısını karşılaştır.
3. Listeyi parmakla sonuna kadar kaydır; son üyeyi ve profilini açabildiğini doğrula.
4. Küçük iPhone ekranında ve büyük yazı ayarında aynı kontrolü tekrarla.
5. Normal üyede çıkarma aksiyonunun bulunmadığını kontrol et. Yönetici çıkarma
   kontrolü yalnızca izinli test grubunda yapılmalı.

Bu adımlar tamamlanmadan iş kaydı “iOS kabulü tamamlandı” olarak kapatılmamalı.
