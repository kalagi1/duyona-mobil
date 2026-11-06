<!doctype html><html lang="tr"><meta charset="utf-8"><body>
<h2>Duyona hesap güvenliği</h2>
<p>{{ $purpose === 'email' ? 'E-posta adresini' : 'Şifreni' }} değiştirmek için doğrulama kodun:</p>
<p style="font-size:28px;letter-spacing:6px">{{ $code }}</p>
<p>Kod 10 dakika geçerlidir ve yalnızca bir kez kullanılabilir. Kodu kimseyle paylaşma.</p>
<p>Bu işlemi sen başlatmadıysan kodu kullanma ve hesabının güvenliğini kontrol et.</p>
</body></html>
