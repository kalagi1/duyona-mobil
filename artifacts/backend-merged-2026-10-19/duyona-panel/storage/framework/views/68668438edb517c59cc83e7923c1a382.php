<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Duyona CMS Giriş</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f7f2ef; margin:0; display:flex; align-items:center; justify-content:center; min-height:100vh; }
    .card { background:#fff; border:1px solid #edd9d1; border-radius:14px; padding:24px; width:360px; }
    h1 { margin:0 0 12px; color:#2b1a14; font-size:20px; }
    input { width:100%; padding:10px; margin:8px 0; border:1px solid #e2d6d1; border-radius:8px; }
    button { width:100%; padding:10px; border:none; background:#b55239; color:#fff; border-radius:8px; font-weight:700; }
    .error { color:#b00; font-size:12px; }
  </style>
</head>
<body>
  <form class="card" method="post" action="/cms/login">
    <?php echo csrf_field(); ?>
    <h1>CMS Giriş</h1>
    <?php if($errors->any()): ?>
      <div class="error"><?php echo e($errors->first()); ?></div>
    <?php endif; ?>
    <input type="email" name="email" placeholder="E-posta" required />
    <input type="password" name="password" placeholder="Şifre" required />
    <button type="submit">Giriş Yap</button>
  </form>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/cms/login.blade.php ENDPATH**/ ?>