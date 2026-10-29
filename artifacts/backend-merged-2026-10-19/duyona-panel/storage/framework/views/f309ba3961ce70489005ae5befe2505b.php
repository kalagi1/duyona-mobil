<?php $__env->startSection('content'); ?>
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Hoş Geldiniz! 🌿</h2>
    <p style="margin:0 0 20px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong><?php echo e($userName); ?></strong>,<br>
        Duyona ailesine katıldığınız için çok mutluyuz. Duygusal sağlığınız bizim için önemli.
    </p>

    <div style="background-color:#faf8f6;border-radius:12px;padding:20px;margin-bottom:24px;">
        <p style="margin:0 0 12px;font-size:14px;font-weight:600;color:#2d2520;">Duyona ile neler yapabilirsiniz?</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
                <td style="padding:6px 0;font-size:13px;color:#6b5e54;">✅ Uzman psikologlarla online görüşme</td>
            </tr>
            <tr>
                <td style="padding:6px 0;font-size:13px;color:#6b5e54;">✅ Grup sohbetleri ve destek odaları</td>
            </tr>
            <tr>
                <td style="padding:6px 0;font-size:13px;color:#6b5e54;">✅ Ruh hali takibi ve kişisel gelişim araçları</td>
            </tr>
            <tr>
                <td style="padding:6px 0;font-size:13px;color:#6b5e54;">✅ Anonim destek toplulukları</td>
            </tr>
        </table>
    </div>

    <p style="margin:0;font-size:13px;color:#9a8d82;line-height:1.6;">
        Herhangi bir sorunuz olursa <a href="mailto:info@duyona.com" style="color:#b55340;text-decoration:none;">info@duyona.com</a> adresinden bize ulaşabilirsiniz.
    </p>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('emails.layout', ['subject' => 'Duyona\'ya Hoş Geldiniz'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/welcome.blade.php ENDPATH**/ ?>