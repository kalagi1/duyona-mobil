<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="apple-itunes-app" content="app-id=6766045251, app-argument=<?php echo e($appUrl); ?>">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Duyona">
  <meta property="og:title" content="<?php echo e($title); ?>">
  <meta property="og:url" content="<?php echo e($shareUrl); ?>">
  <title><?php echo e($title); ?></title>
  <style>
    body { margin: 0; padding: 20px; min-height: 100svh; box-sizing: border-box; display: grid; place-items: center; background: #faf5f0; color: #302722; font-family: system-ui, sans-serif; }
    main { box-sizing: border-box; width: min(100%, 420px); background: white; border: 1px solid #eadcd4; border-radius: 24px; padding: 32px; text-align: center; }
    h1 { margin: 0 0 24px; font-size: 1.5rem; }
    a { color: #8f3d2e; }
    .open { display: block; padding: 13px; border-radius: 12px; background: #a34a38; color: white; text-decoration: none; font-weight: 650; }
    nav { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 20px; margin-top: 20px; }
  </style>
</head>
<body>
  <main>
    <h1><?php echo e($title); ?></h1>
    <a class="open" href="<?php echo e($appUrl); ?>">Duyona’da aç</a>
    <nav aria-label="Duyona’yı indir">
      <a href="https://apps.apple.com/tr/app/duyona/id6766045251">App Store</a>
      <a href="https://play.google.com/store/apps/details?id=com.duyonaPsyApp">Google Play</a>
    </nav>
  </main>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/share/open.blade.php ENDPATH**/ ?>