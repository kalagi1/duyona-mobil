<?php $__env->startSection('content'); ?>
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Başvuru Sonucu</h2>
    <p style="margin:0 0 20px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong><?php echo e($userName); ?></strong>,<br>
        <?php echo e($roleName); ?> başvurunuz incelendi ancak şu aşamada onaylanamamıştır.
    </p>

    <?php if($reason): ?>
    <div style="background-color:#fdf2f0;border:1px solid #f5c6cb;border-radius:12px;padding:16px;margin-bottom:24px;">
        <p style="margin:0 0 4px;font-size:12px;color:#9a8d82;text-transform:uppercase;letter-spacing:0.5px;">Gerekçe</p>
        <p style="margin:0;font-size:14px;color:#6b5e54;line-height:1.5;"><?php echo e($reason); ?></p>
    </div>
    <?php endif; ?>

    <p style="margin:0;font-size:13px;color:#9a8d82;line-height:1.6;">
        Eksik belgelerinizi tamamlayarak tekrar başvurabilirsiniz. Detaylı bilgi için <a href="mailto:info@duyona.com" style="color:#b55340;text-decoration:none;">info@duyona.com</a> adresine yazabilirsiniz.
    </p>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('emails.layout', ['subject' => 'Başvurunuz Hakkında'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/application-rejected.blade.php ENDPATH**/ ?>