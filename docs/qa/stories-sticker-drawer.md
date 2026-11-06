# Story çıkartmaları — 5 Kasım 2026

Alt ortadaki ok yukarı çekilince veya üstteki çıkartma düğmesine dokunulunca kompakt panel açılır. Konum, kişi ve bağlantı kendi metin boyutlarında yerleşir; seçim çerçevesi gösterilmez. Kısa dokunuş dört görünüm arasında geçer; uzun basış içeriği düzenler. Taşıma, iki parmakla ölçekleme/döndürme ve geri alma korunur.

Emoji, telefonun gerçek klavyesinden girilir; sabit emoji kataloğu ve GIF ekleme arayüzü yoktur. Eski taslakların GIF verileri için mevcut render desteği korunmuştur. Backend değişikliği gerekmez; görünüm gerçek export medyasına işlenir, tıklanabilir hedefler mevcut payload biçimini kullanır.

Doğrulama:

- Story TypeScript ve lint kontrolleri geçti.
- Story testleri: 138/138 geçti. Uygulama regresyon testleri önceki çalıştırmada 288/288 geçti.
- Gerçek iPhone üzerinde canlı konum araması, hesap etiketi, görünümün kaydedilmesi, panel seçenekleri, aile emojisi girişi ve gerçek 1080×1920 JPEG export kontrol edildi. Test gerçek bileşen callback'lerini programatik çağırır; fiziksel parmak hareketi testi değildir.
- Orijinal medya değişmedi; test ayrı yerel kopyada yapıldı, son çekim işaretçisi geri yüklendi. Yayınlama, DM, beğeni veya fotoğraf arşivine yazma yapılmadı.
- Görsel kontrolde bulunan uzun kullanıcı adının satır kırılması ve kısa bağlantı yüksekliği sonradan düzeltildi. Bu son düzeltmeler otomatik testlerden geçti; cihaz geliştirme bağlantısı kapandığından son sürüm için native tekrar tamamlanamadı. Ekran görüntüleri bu iki düzeltmeden önceki sürümü gösterir.

Kanıtlar: `artifacts/qa/story-sticker-drawer/`. Phase 09 çalışmasına geçilmedi.
