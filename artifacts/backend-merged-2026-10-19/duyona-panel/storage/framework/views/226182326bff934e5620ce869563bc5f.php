<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <title>Sertifika</title>
    <style>
        @page { margin: 0; }
        body { font-family: DejaVu Sans, sans-serif; background: #ffffff; color: #1e293b; }
        .page { position: relative; width: 100%; height: 100%; padding: 64px 72px 54px; box-sizing: border-box; text-align: center; }
        .border { position: absolute; inset: 18px; border: 1px solid #eef0f4; border-radius: 18px; }
        .name { font-size: 34px; font-weight: 700; margin: 10px 0 14px; color: #0f172a; }
        .name-line { width: 360px; height: 1px; background: #ead9d4; margin: 0 auto 30px; }
        .desc { max-width: 720px; margin: 0 auto; font-size: 15px; line-height: 1.75; color: #475569; }
        .desc-highlight { color: #b75b4f; font-weight: 700; }
        .desc-strong { color: #0f172a; font-weight: 700; }
        .score-box { width: 250px; margin: 42px auto 54px; padding: 26px 16px; border: 1px solid #ececf1; border-radius: 24px; background: #fbfbfc; }
        .score-label { font-size: 12px; font-weight: 700; color: #98a2b3; margin-bottom: 12px; }
        .score-value { font-size: 34px; font-weight: 700; color: #b75b4f; }
        .footer { position: absolute; left: 48px; right: 48px; bottom: 54px; }
        .footer-grid { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .footer-grid td { vertical-align: bottom; text-align: center; }
        .seal { width: 82px; height: 82px; border: 3px solid #263246; border-radius: 9999px; padding: 7px; margin: 0 auto; box-sizing: border-box; }
        .seal-inner { width: 100%; height: 100%; border-radius: 9999px; background: #17233b; display: flex; align-items: center; justify-content: center; overflow: hidden; }
        .seal-inner img { width: 38px; height: 38px; object-fit: contain; }
        .line { width: 190px; height: 1px; background: #cfd4dc; margin: 0 auto 10px; }
        .role { font-size: 10px; font-weight: 700; color: #667085; }
        .sign-image { width: 148px; max-height: 56px; object-fit: contain; display: block; margin: 0 auto 4px; }
        .sign-image-rotated { width: 56px; height: 148px; object-fit: contain; display: block; margin: 0 auto 4px; transform: rotate(90deg); transform-origin: center; }
        .sign-name { font-size: 12px; font-weight: 700; color: #111827; margin-bottom: 6px; }
        .meta { position: absolute; left: 56px; right: 56px; bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; color: #94a3b8; font-size: 8px; }
        .meta strong { display: block; font-size: 11px; color: #475569; margin-bottom: 3px; }
        .meta-center { text-align: center; }
        .qr { width: 54px; height: 54px; object-fit: contain; background: #fff; padding: 4px; border: 1px solid #e5e7eb; border-radius: 8px; }
        .cert-no { font-size: 11px; font-weight: 700; color: #475569; }
    </style>
</head>
<body>
    <div class="page">
        <div class="border"></div>
        <div class="name"><?php echo e($user->name); ?></div>
        <div class="name-line"></div>

        <div class="desc">
            <span class="desc-highlight">Masa Yöneticisi Eğitim Programı</span>
            kapsamında
            <span class="desc-strong"><?php echo e($course->title); ?></span>
            ve tüm değerlendirmeleri başarıyla tamamlamıştır.
        </div>

        <div class="score-box">
            <div class="score-label">Ortalama Başarı Yüzdesi</div>
            <div class="score-value">%100</div>
        </div>

        <div class="footer">
            <table class="footer-grid">
                <tr>
                    <td>
                        <img class="sign-image-rotated" src="<?php echo e(public_path('assets/sezer-dusgun-imza.png')); ?>" alt="Sezer Düşgün İmza">
                        <div class="sign-name">Sezer Düşgün</div>
                        <div class="line"></div>
                        <div class="role">Eğitim Koordinatörü</div>
                    </td>
                    <td>
                        <div class="seal">
                            <div class="seal-inner">
                                <img src="<?php echo e(public_path('assets/duyona-logo.png')); ?>" alt="Duyona Logo">
                            </div>
                        </div>
                    </td>
                    <td>
                        <img class="sign-image" src="<?php echo e(public_path('assets/umut-berk-dogru-imza.jpg')); ?>" alt="Umut Berk Doğru İmza">
                        <div class="sign-name">Umut Berk Doğru</div>
                        <div class="line"></div>
                        <div class="role">Platform Yöneticisi</div>
                    </td>
                </tr>
            </table>
        </div>

        <div class="meta">
            <div>
                <strong>Veriliş Tarihi</strong>
                <?php echo e(\Carbon\Carbon::parse($issued_at)->format('d.m.Y')); ?>

            </div>
            <div class="meta-center">
                <?php if(!empty($qrImageDataUri)): ?>
                    <img class="qr" src="<?php echo e($qrImageDataUri); ?>" alt="Sertifika QR">
                <?php endif; ?>
            </div>
            <div style="text-align: right;">
                <strong>Sertifika No</strong>
                <div class="cert-no"><?php echo e($certificateNo ?? '-'); ?></div>
            </div>
        </div>
    </div>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/certificates/template.blade.php ENDPATH**/ ?>