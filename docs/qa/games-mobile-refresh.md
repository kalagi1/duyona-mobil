# Altı oyun — mobil görünüm ve erişim kontrolü

Tarih: 5 Kasım 2026

## Değişiklik

- Ortak oyun listesi kompakt, tek sütunlu mobil kartlara dönüştürüldü. Her oyunda
  kısa oynama yönergesi ve belirgin Oyna alanı var; tablet genişliğinde iki sütun.
- 2048: daha sakin skor yüzeyleri ve sade yönergeler. 2048/Yılan ortak yön
  düğmeleri 52×52 pt, aralıklı ve belirgin sınırlı. Kaydırma kontrolü korunur.
- Yılan: varsayılan Rahat (220 ms) ve Normal (160 ms) hız seçimi. Hız değişimi
  oyunu duraklatır; devam etmeden önce kontrol oyuncudadır. Hareket animasyonu
  seçilen hızla eşleşir. Küçük ekran için boşluklar azaltıldı.
- Hafıza: iki kart eşleştirme yönergesi netleştirildi; bilgi satırı dar alanda
  sarılabilir. Kart ve kayıtlı skor davranışı korundu.
- Stroop: geniş renk etiketleri, en az 48 pt yüksek seçimler ve somut bir
  kırmızı/mavi örneği. Başlatma butonları erişilebilir biçimde etiketlendi.
- Sudoku: seçili hücre/sayı akışı ilerleme satırında açıklanıyor; kaydet/devam et,
  undo, silme, not ve ipucu kontrolleri korunur.
- Son Yaprak: giriş ekranı daha kompakt, metin kontrastı/yazı boyutu artırıldı,
  mod düğmeleri en az 48 pt, başlatma en az 52 pt. Dokunma/mikrofon seçimi ve
  doğa sahnesi korunur. Mikrofon izni verilmeden dokunma modu kullanılabilir.

Oyun dosyaları, skor ve ilerleme anahtarları silinmedi/değiştirilmedi. Menüden
kaldırılan ayarlar grubu geri eklenmedi.

## Otomatik doğrulama

```sh
node --test tests/games-navigation.test.cjs tests/games-mobile-controls.test.cjs tests/game-2048-render.test.cjs tests/game-2048-gestures.test.cjs tests/snake-corners.test.cjs tests/memory-card-states.test.cjs tests/sudoku-layout.test.cjs tests/sudoku-save-resume.test.cjs
```

33 test başarılı. Keşfet oyun kartı ve profil kısayolu aynı /games rotasına
ulaşıyor; ortak listedeki altı ayrı oyun butonu ve route dosyaları mevcut.
320/390/430/768 genişlikleri, yön düğmeleri, 2048 kaydırmaları/geri davranışı,
Yılan köşeleri ve gerçek hareket zamanlayıcısında iki hız, hafıza kart durumları,
Stroop açılışı/renk düğmeleri, Sudoku yerleşimi ve kayıt/devam et kapsandı.
Native sınırlar mocklandı; bu testler telefonda dokunarak oynama kabulü değildir.

```sh
npx expo export --platform ios --output-dir /private/tmp/duyona-games-ios-verified --max-workers 2
```

Tam iOS export başarılı: Hermes entry bundle ve asset'ler oluşturuldu. Bu bir
cihaza kurulum veya native oynanış testi değildir. Yeni hub, yön bileşeni, 2048 ve
yeni UI testleri lint temiz. Diğer oyunlarda önceden bulunan hook/ref/purity lint
hataları nedeniyle tüm oyunlar için lint temiz sonucu verilmedi.

## Cihaz durumu ve açık kabul

Bağlı iPhone 13 ve açık development build kullanıcı tarafından doğrulandı.
`npm run start:device` çalıştırıldı; Metro 8081 portunda hazır bırakıldı.
Telefonun ekranı/dokunma kontrolü bu oturumun araçlarında bulunmuyor. Simulator
UI birkaç kez açıldı fakat etkileşimlerde noWindowsAvailable/pencere değişikliği
hataları alındı; oyun ekranlarında native dokunma doğrulaması tamamlanamadı.
Dolayısıyla “altı oyun fiziksel telefonda sorunsuz” sonucu henüz verilemez.

Fiziksel iPhone kabulü:

1. Güncel development build'i Metro'ya bağla/gerekirse Reload yap.
2. Keşfet → Oyunlar: Son Yaprak, Sudoku, Yılan, 2048, Hafıza, Stroop'u sırayla aç;
   her birinden geri dön. Aynı altı oyunu Profil → Oyunlar kısayolundan da aç.
3. Son Yaprak'ta dokunma moduyla başlat/denge kontrolünü; Sudoku'da sayı, kaydet
   ve devam et; Yılan'da Rahat/Normal, yön tuşu ve kaydırma; 2048'de yön tuşu ve
   kaydırma; Hafıza'da iki kart; Stroop'ta Başla ve renk seçimini doğrula.
4. Küçük ekran, büyük yazı ve ekran döndürmede oyun alanı/alt kontrollerin
   kesilmediğini kontrol et. Skorları sıfırlamadan çıkış/giriş yap.
