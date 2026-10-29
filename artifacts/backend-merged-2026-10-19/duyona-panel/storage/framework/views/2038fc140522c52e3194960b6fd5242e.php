<?php $__env->startSection('content'); ?>
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Şifre Sıfırlama</h2>
    <p style="margin:0 0 24px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong><?php echo e($userName); ?></strong>,<br>
        Şifre sıfırlama talebiniz alındı. Aşağıdaki kodu kullanarak şifrenizi yenileyebilirsiniz.
    </p>

    <div style="background-color:#faf8f6;border:2px dashed #e0d5ca;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
        <p style="margin:0 0 4px;font-size:12px;color:#9a8d82;text-transform:uppercase;letter-spacing:1px;">Doğrulama Kodu</p>
        <p style="margin:0;font-size:36px;font-weight:800;color:#b55340;letter-spacing:8px;"><?php echo e($code); ?></p>
    </div>

    <p style="margin:0 0 6px;font-size:13px;color:#9a8d82;">
        Bu kod <strong>10 dakika</strong> süreyle geçerlidir.
    </p>
    <p style="margin:0;font-size:13px;color:#9a8d82;">
        Bu talebi siz yapmadıysanız bu e-postayı görmezden gelebilirsiniz. Hesabınız güvende.
    </p>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('emails.layout', ['subject' => 'Şifre Sıfırlama Kodu'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/password-reset-code.blade.php ENDPATH**/ ?>