<?php $__env->startSection('content'); ?>
    <h2 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#2d2520;">Randevunuz İptal Edildi</h2>
    <p style="margin:0 0 20px;font-size:14px;color:#6b5e54;line-height:1.6;">
        Merhaba <strong><?php echo e($userName); ?></strong>,<br>
        Aşağıdaki randevunuz iptal edilmiştir.
    </p>

    <div style="background-color:#fdf2f0;border-radius:12px;padding:20px;margin-bottom:24px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
                <td style="padding:8px 0;font-size:13px;color:#9a8d82;width:100px;">Psikolog</td>
                <td style="padding:8px 0;font-size:14px;font-weight:600;color:#2d2520;"><?php echo e($psychologistName); ?></td>
            </tr>
            <tr>
                <td style="padding:8px 0;font-size:13px;color:#9a8d82;">Tarih</td>
                <td style="padding:8px 0;font-size:14px;font-weight:600;color:#2d2520;"><?php echo e($date); ?></td>
            </tr>
            <tr>
                <td style="padding:8px 0;font-size:13px;color:#9a8d82;">Saat</td>
                <td style="padding:8px 0;font-size:14px;font-weight:600;color:#2d2520;"><?php echo e($time); ?></td>
            </tr>
            <?php if($reason): ?>
            <tr>
                <td style="padding:8px 0;font-size:13px;color:#9a8d82;">Sebep</td>
                <td style="padding:8px 0;font-size:14px;color:#6b5e54;"><?php echo e($reason); ?></td>
            </tr>
            <?php endif; ?>
        </table>
    </div>

    <p style="margin:0;font-size:13px;color:#9a8d82;line-height:1.6;">
        Yeni bir randevu oluşturmak için uygulama üzerinden psikolog arayabilirsiniz.
    </p>
<?php $__env->stopSection(); ?>

<?php echo $__env->make('emails.layout', ['subject' => 'Randevu İptal Edildi'], array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?><?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/appointment-cancelled.blade.php ENDPATH**/ ?>