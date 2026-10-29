<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?php echo e($subject ?? 'Duyona'); ?></title>
</head>
<body style="margin:0;padding:0;background-color:#f5f3f0;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f5f3f0;padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.06);">
                    
                    <tr>
                        <td style="background-color:#b55340;padding:28px 32px;text-align:center;">
                            <h1 style="margin:0;font-size:24px;font-weight:700;color:#ffffff;letter-spacing:0.5px;">Duyona</h1>
                            <p style="margin:4px 0 0;font-size:12px;color:rgba(255,255,255,0.75);letter-spacing:0.3px;">Duygusal destek platformu</p>
                        </td>
                    </tr>

                    
                    <tr>
                        <td style="padding:32px;">
                            <?php echo $__env->yieldContent('content'); ?>
                        </td>
                    </tr>

                    
                    <tr>
                        <td style="padding:20px 32px;background-color:#faf8f6;border-top:1px solid #f0ebe6;text-align:center;">
                            <p style="margin:0;font-size:12px;color:#9a8d82;line-height:1.6;">
                                Bu e-posta <strong>Duyona</strong> platformu tarafından gönderilmiştir.<br>
                                Sorularınız için <a href="mailto:info@duyona.com" style="color:#b55340;text-decoration:none;">info@duyona.com</a> adresine yazabilirsiniz.
                            </p>
                            <p style="margin:12px 0 0;font-size:11px;color:#c4b9ae;">&copy; <?php echo e(date('Y')); ?> Duyona. Tüm hakları saklıdır.</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/emails/layout.blade.php ENDPATH**/ ?>