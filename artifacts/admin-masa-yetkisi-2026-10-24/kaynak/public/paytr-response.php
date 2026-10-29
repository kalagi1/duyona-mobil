<?php

$status = strtolower(trim((string) ($_GET['status'] ?? 'pending')));
$session = trim((string) ($_GET['session'] ?? ''));
$merchantOid = trim((string) ($_GET['merchant_oid'] ?? ''));

$isSuccess = $status === 'success';
$isFailed = $status === 'failed';

$title = 'Odeme Sonucu Bekleniyor';
$message = 'Odeme sonuclandiriliyor. Bu pencereyi kapatip uygulamaya geri donebilirsin.';
$badge = 'ISLENIYOR';
$accent = '#A34A38';
$surface = '#FFF7F3';

if ($isSuccess) {
    $title = 'Odeme Basarili';
    $message = 'Odemen basariyla alindi. Randevu onayi kisa sure icinde ekranina yansiyacaktir.';
    $badge = 'BASARILI';
    $accent = '#1E8E5A';
    $surface = '#EEF9F2';
} elseif ($isFailed) {
    $title = 'Odeme Basarisiz';
    $message = 'Odeme tamamlanamadi veya islem iptal edildi. Dilersen tekrar deneyebilirsin.';
    $badge = 'BASARISIZ';
    $accent = '#C44B37';
    $surface = '#FFF1EE';
}

$appDeepLink = 'duyona://payment-result?status=' . rawurlencode($status);
if ($session !== '') {
    $appDeepLink .= '&session=' . rawurlencode($session);
}
if ($merchantOid !== '') {
    $appDeepLink .= '&merchant_oid=' . rawurlencode($merchantOid);
}
?>
<!doctype html>
<html lang="tr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Duyona Odeme Sonucu</title>
    <style>
        :root {
            color-scheme: light;
        }

        * {
            box-sizing: border-box;
        }

        body {
            margin: 0;
            min-height: 100vh;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            background:
                radial-gradient(circle at top, rgba(163, 74, 56, 0.12), transparent 38%),
                linear-gradient(180deg, #fffdfa 0%, #fff7f1 100%);
            color: #1d2736;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
        }

        .card {
            width: min(100%, 560px);
            background: #ffffff;
            border-radius: 28px;
            padding: 32px 28px;
            box-shadow: 0 22px 60px rgba(29, 39, 54, 0.12);
            border: 1px solid rgba(163, 74, 56, 0.12);
        }

        .brand {
            font-size: 14px;
            letter-spacing: 0.24em;
            font-weight: 700;
            color: #A34A38;
            margin-bottom: 18px;
        }

        .badge {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 38px;
            padding: 8px 14px;
            border-radius: 999px;
            background: <?php echo htmlspecialchars($surface, ENT_QUOTES, 'UTF-8'); ?>;
            color: <?php echo htmlspecialchars($accent, ENT_QUOTES, 'UTF-8'); ?>;
            font-size: 13px;
            font-weight: 800;
            letter-spacing: 0.12em;
        }

        h1 {
            font-size: clamp(28px, 5vw, 40px);
            line-height: 1.1;
            margin: 18px 0 12px;
        }

        p {
            font-size: 17px;
            line-height: 1.6;
            color: #536176;
            margin: 0;
        }

        .meta {
            margin-top: 24px;
            padding: 18px;
            border-radius: 18px;
            background: #faf6f2;
            border: 1px solid rgba(163, 74, 56, 0.08);
        }

        .meta-row {
            display: flex;
            justify-content: space-between;
            gap: 16px;
            font-size: 14px;
            padding: 6px 0;
            color: #536176;
        }

        .meta-row strong {
            color: #1d2736;
        }

        .actions {
            display: flex;
            flex-wrap: wrap;
            gap: 12px;
            margin-top: 26px;
        }

        .button {
            appearance: none;
            border: 0;
            text-decoration: none;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 54px;
            padding: 0 22px;
            border-radius: 18px;
            font-size: 16px;
            font-weight: 700;
            cursor: pointer;
        }

        .button-primary {
            background: #A34A38;
            color: #fff;
        }

        .button-secondary {
            background: #f3f5f8;
            color: #1d2736;
        }
    </style>
</head>
<body>
    <main class="card">
        <div class="brand">DUYONA</div>
        <div class="badge"><?php echo htmlspecialchars($badge, ENT_QUOTES, 'UTF-8'); ?></div>
        <h1><?php echo htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></h1>
        <p><?php echo htmlspecialchars($message, ENT_QUOTES, 'UTF-8'); ?></p>

        <section class="meta">
            <div class="meta-row">
                <span>Durum</span>
                <strong><?php echo htmlspecialchars($status ?: 'pending', ENT_QUOTES, 'UTF-8'); ?></strong>
            </div>
            <?php if ($session !== ''): ?>
                <div class="meta-row">
                    <span>Oturum</span>
                    <strong><?php echo htmlspecialchars($session, ENT_QUOTES, 'UTF-8'); ?></strong>
                </div>
            <?php endif; ?>
            <?php if ($merchantOid !== ''): ?>
                <div class="meta-row">
                    <span>Siparis</span>
                    <strong><?php echo htmlspecialchars($merchantOid, ENT_QUOTES, 'UTF-8'); ?></strong>
                </div>
            <?php endif; ?>
        </section>

        <div class="actions">
            <a class="button button-primary" href="<?php echo htmlspecialchars($appDeepLink, ENT_QUOTES, 'UTF-8'); ?>">Uygulamaya Don</a>
            <button class="button button-secondary" type="button" onclick="window.close()">Pencereyi Kapat</button>
        </div>
    </main>
</body>
</html>
