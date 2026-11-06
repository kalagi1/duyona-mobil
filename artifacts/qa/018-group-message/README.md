# 018 — Grup mesajı gönderen kimliği: iOS görsel kontrol

5 Kasım 2026 · iPhone 16 · iOS 18.4 · güncel Metro development build

Gerçek uygulamada Mesajlar → Deneme grubu açıldı. Gelen sesli mesajın solunda
profil fotoğrafı; yanında Zehra Sena İslamoğlu ve @zehrasenaislamoglu görüldü.
Fotoğraf, gönderen adı, kullanıcı adı ve sesli mesaj kartı arasında çakışma yoktu.

Ayrıca gerçek GroupMessageRow bileşeni geçici, yalnız development ortamına açık
bir önizlemede yerel test verileriyle incelendi:

- Aynı adlı iki kullanıcı @deniz1 ve @deniz2 ile ayırt edildi.
- Aynı kişinin ardışık mesajlarının avatarları ve metin sütunu hizalıydı.
- Fotoğrafı olmayan kullanıcıda baş harf avatarı göründü.
- Çok uzun ad ve kullanıcı adı tek satırda üç noktayla kısaldı.
- Uzun mesaj metni ekran genişliğine göre alt satıra geçti; yatay taşma olmadı.
- Tam ad ve kullanıcı adı erişilebilirlik etiketinde korunuyordu.

Sunucuya test mesajı gönderilmedi; kişi/grup bilgileri değiştirilmedi.
Geçici app/qa-group-message.jsx rotası inceleme sonrası kaldırıldı.
preview.jsx, tekrar kontrol gerekirse app/qa-group-message.jsx konumuna geçici
olarak kopyalanmak üzere saklandı; bağımsız çalıştırılabilir bir ekran değildir.
