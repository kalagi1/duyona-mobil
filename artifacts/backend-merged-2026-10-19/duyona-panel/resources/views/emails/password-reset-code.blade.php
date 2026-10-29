@extends('emails.layout', ['subject' => 'Şifre Sıfırlama Kodu'])

@section('content')
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Şifre Sıfırlama</h2>
    <p style="margin:0 0 24px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong>{{ $userName }}</strong>,<br>
        Şifre sıfırlama talebiniz alındı. Aşağıdaki kodu kullanarak şifrenizi yenileyebilirsiniz.
    </p>

    <div style="background-color:#faf8f6;border:2px dashed #e0d5ca;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
        <p style="margin:0 0 4px;font-size:12px;color:#9a8d82;text-transform:uppercase;letter-spacing:1px;">Doğrulama Kodu</p>
        <p style="margin:0;font-size:36px;font-weight:800;color:#b55340;letter-spacing:8px;">{{ $code }}</p>
    </div>

    <p style="margin:0 0 6px;font-size:13px;color:#9a8d82;">
        Bu kod <strong>10 dakika</strong> süreyle geçerlidir.
    </p>
    <p style="margin:0;font-size:13px;color:#9a8d82;">
        Bu talebi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz. Hesabınız güvende.
    </p>
@endsection
