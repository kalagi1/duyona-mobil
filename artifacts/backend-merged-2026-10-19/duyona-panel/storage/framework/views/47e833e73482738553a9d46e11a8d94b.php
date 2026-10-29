<!doctype html>
<html lang="tr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?php echo e($title); ?> | Duyona</title>
    <style>
        :root {
            --bg: #f8f6f6;
            --card: #ffffff;
            --primary: #b55239;
            --primary-soft: #fff7ed;
            --border: #eadfd8;
            --text: #0f172a;
            --muted: #64748b;
            --danger: #dc2626;
            --success: #15803d;
        }
        * { box-sizing: border-box; }
        body {
            margin: 0;
            font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            background: linear-gradient(180deg, #fff8f4 0%, var(--bg) 100%);
            color: var(--text);
        }
        .wrap {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
        }
        .panel {
            width: 100%;
            max-width: 720px;
        }
        .hero, .card {
            background: var(--card);
            border-radius: 28px;
            border: 1px solid #f1e7e1;
            box-shadow: 0 24px 50px rgba(15, 23, 42, 0.08);
        }
        .hero {
            padding: 28px;
            background: linear-gradient(180deg, #fff8f4 0%, #fff 100%);
            margin-bottom: 18px;
        }
        .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 10px 14px;
            border-radius: 999px;
            background: var(--primary-soft);
            color: var(--primary);
            font-weight: 700;
            font-size: 13px;
            margin-bottom: 16px;
        }
        h1 {
            margin: 0 0 10px;
            font-size: 32px;
            line-height: 1.15;
        }
        .sub {
            margin: 0;
            font-size: 16px;
            line-height: 1.7;
            color: #475569;
        }
        .card {
            padding: 24px;
        }
        .status {
            border-radius: 18px;
            padding: 14px 16px;
            font-size: 14px;
            margin-bottom: 18px;
        }
        .status.success {
            background: #f0fdf4;
            color: var(--success);
            border: 1px solid #bbf7d0;
        }
        .status.error {
            background: #fef2f2;
            color: var(--danger);
            border: 1px solid #fecaca;
        }
        label {
            display: block;
            font-size: 14px;
            font-weight: 700;
            margin-bottom: 8px;
        }
        input {
            width: 100%;
            height: 54px;
            border-radius: 18px;
            border: 1px solid #e2e8f0;
            padding: 0 16px;
            font-size: 15px;
            outline: none;
            transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        input:focus {
            border-color: rgba(181, 82, 57, 0.45);
            box-shadow: 0 0 0 4px rgba(181, 82, 57, 0.12);
        }
        .grid {
            display: grid;
            gap: 16px;
        }
        .actions {
            display: flex;
            gap: 12px;
            flex-wrap: wrap;
            margin-top: 18px;
        }
        .btn {
            height: 52px;
            border-radius: 18px;
            border: none;
            padding: 0 22px;
            font-size: 15px;
            font-weight: 800;
            cursor: pointer;
        }
        .btn-primary {
            background: var(--primary);
            color: #fff;
        }
        .btn-secondary {
            background: #fff;
            color: #475569;
            border: 1px solid #e2e8f0;
        }
        .hint {
            margin-top: 12px;
            font-size: 13px;
            color: var(--muted);
            line-height: 1.6;
        }
        .warnings {
            margin: 22px 0 0;
            padding: 0;
            list-style: none;
            display: grid;
            gap: 10px;
        }
        .warnings li {
            display: flex;
            gap: 10px;
            align-items: flex-start;
            color: #475569;
            line-height: 1.6;
        }
        .dot {
            width: 9px;
            height: 9px;
            border-radius: 999px;
            background: var(--primary);
            margin-top: 8px;
            flex: none;
        }
        .divider {
            height: 1px;
            background: #f1f5f9;
            margin: 24px 0;
        }
        .phone {
            display: inline-flex;
            margin-top: 8px;
            padding: 8px 12px;
            border-radius: 999px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            color: #334155;
            font-size: 13px;
            font-weight: 700;
        }
        .error-text {
            color: var(--danger);
            font-size: 13px;
            margin-top: 8px;
        }
        @media (max-width: 640px) {
            .wrap { padding: 16px; }
            .hero, .card { border-radius: 22px; }
            h1 { font-size: 26px; }
        }
    </style>
</head>
<body>
<div class="wrap">
    <div class="panel">
        <div class="hero">
            <div class="badge">Duyona • <?php echo e($subtitle); ?></div>
            <h1><?php echo e($heroTitle); ?></h1>
            <p class="sub"><?php echo e($heroText); ?></p>
            <ul class="warnings">
                <?php $__currentLoopData = $warningList; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $warning): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                    <li><span class="dot"></span><span><?php echo e($warning); ?></span></li>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
            </ul>
        </div>

        <div class="card">
            <?php if(session('status_message')): ?>
                <div class="status <?php echo e(session('status_type', 'success')); ?>"><?php echo e(session('status_message')); ?></div>
            <?php endif; ?>

            <?php if($errors->any()): ?>
                <div class="status error"><?php echo e($errors->first()); ?></div>
            <?php endif; ?>

            <form method="post" action="<?php echo e(route($sendRoute)); ?>" class="grid">
                <?php echo csrf_field(); ?>
                <div>
                    <label for="username">Kullanıcı Adı</label>
                    <input id="username" name="username" type="text" value="<?php echo e($username); ?>" placeholder="kullaniciadi" autocomplete="username">
                    <div class="hint">Kayıtlı kullanıcı adını gir. Doğrulama kodu kayıtlı telefon numarasına SMS olarak gönderilir.</div>
                </div>
                <div class="actions">
                    <button class="btn btn-primary" type="submit">Doğrulama Kodu Gönder</button>
                </div>
            </form>

            <div class="divider"></div>

            <form method="post" action="<?php echo e(route($confirmRoute)); ?>" class="grid">
                <?php echo csrf_field(); ?>
                <div>
                    <label for="username_verify">Kullanıcı Adı</label>
                    <input id="username_verify" name="username" type="text" value="<?php echo e($username); ?>" placeholder="kullaniciadi" autocomplete="username">
                </div>
                <div>
                    <label for="code">SMS Doğrulama Kodu</label>
                    <input id="code" name="code" type="text" inputmode="numeric" placeholder="6 haneli kod" autocomplete="one-time-code">
                    <?php if($maskedPhone): ?>
                        <div class="phone">Kod gönderilen telefon: <?php echo e($maskedPhone); ?></div>
                    <?php endif; ?>
                </div>
                <div class="actions">
                    <button class="btn btn-primary" type="submit"><?php echo e($submitLabel); ?></button>
                </div>
                <div class="hint">Kod doğrulanınca işlem uygulanır. <?php echo e($successLabel); ?>.</div>
            </form>
        </div>
    </div>
</div>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/public-account-action.blade.php ENDPATH**/ ?>