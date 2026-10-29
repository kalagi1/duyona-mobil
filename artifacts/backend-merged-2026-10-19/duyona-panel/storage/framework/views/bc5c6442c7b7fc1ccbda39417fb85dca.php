<?php $__env->startSection('content'); ?>
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Başvurunuz Onaylandı!</h2>
    <p style="margin:0 0 20px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong><?php echo e($userName); ?></strong>,<br>
        <?php echo e($roleName); ?> başvurunuz incelendi ve <strong style="color:#27ae60;">onaylandı</strong>.
    </p>

    <div style="background-color:#f0faf0;border:1px solid #d4edda;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
        <p style="margin:0;font-size:32px;">🎉</p>
        <p style="margin:8px 0 0;font-size:15px;font-weight:700;color:#27ae60;">Tebrikler!</p>
        <p style="margin:4px 0 0;font-size:13px;color:#6b5e54;">Artık <?php echo e($roleName); ?> olarak platformu kullanabilirsiniz.</p>
    </div>

    <p style="margin:0;font-size:13px;color:#9a8d82;line-height:1.6;">
        Uygulamaya giriş yaparak hemen başlayabilirsiniz. Sorularınız için <a href="mailto:info@duyona.com" style="color:#b55340;text-decoration:none;">info@duyona.com</a> adresine yazabilirsiniz.
    </p>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('emails.layout', ['subject' => 'Başvurunuz Onaylandı'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/application-approved.blade.php ENDPATH**/ ?>