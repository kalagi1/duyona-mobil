<?php

$session = trim((string) ($_GET['session'] ?? ''));
$merchantOid = trim((string) ($_GET['merchant_oid'] ?? ''));
$title = trim((string) ($_GET['title'] ?? 'Duyona Odeme'));
$checkoutUrl = trim((string) ($_GET['checkout_url'] ?? ''));

$validCheckoutUrl = filter_var($checkoutUrl, FILTER_VALIDATE_URL)
    && str_starts_with($checkoutUrl, 'https://www.paytr.com/');
?>
<!doctype html>
<html lang="tr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title><?php echo htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></title>
    <style>
        * { box-sizing: border-box; }
        html, body {
            margin: 0;
            padding: 0;
            min-height: 100%;
            height: 100%;
            background: #fff;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        body {
            display: flex;
            flex-direction: column;
        }
        .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            min-height: 78px;
            padding: max(20px, env(safe-area-inset-top)) 20px 18px;
            border-bottom: 1px solid #eef1f4;
            background: #ffffff;
        }
        .title {
            margin: 0;
            font-size: 32px;
            line-height: 1.1;
            font-weight: 800;
            color: #172033;
        }
        .meta {
            margin-top: 6px;
            font-size: 13px;
            color: #667085;
        }
        .content {
            flex: 1;
            min-height: 0;
            background: #fff;
        }
        iframe {
            border: 0;
            width: 100%;
            height: 100%;
            min-height: calc(100vh - 78px);
            display: block;
        }
        .error-wrap {
            min-height: calc(100vh - 78px);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
            background: linear-gradient(180deg, #fffdfa 0%, #fff7f1 100%);
        }
        .error-card {
            width: min(100%, 520px);
            background: #fff;
            border: 1px solid rgba(163, 74, 56, 0.12);
            border-radius: 28px;
            padding: 28px;
            box-shadow: 0 22px 60px rgba(29, 39, 54, 0.12);
        }
        .error-card h2 {
            margin: 0 0 10px;
            font-size: 34px;
            color: #172033;
        }
        .error-card p {
            margin: 0;
            font-size: 18px;
            line-height: 1.6;
            color: #667085;
        }
    </style>
</head>
<body>
    <header class="header">
        <div>
            <h1 class="title"><?php echo htmlspecialchars($title, ENT_QUOTES, 'UTF-8'); ?></h1>
            <?php if ($session !== '' || $merchantOid !== ''): ?>
                <div class="meta">
                    <?php echo htmlspecialchars($session !== '' ? $session : $merchantOid, ENT_QUOTES, 'UTF-8'); ?>
                </div>
            <?php endif; ?>
        </div>
    </header>

    <main class="content">
        <?php if ($validCheckoutUrl): ?>
            <iframe
                id="paytr-frame"
                src="<?php echo htmlspecialchars($checkoutUrl, ENT_QUOTES, 'UTF-8'); ?>"
                name="paytriframe"
                scrolling="yes"
                allow="payment *"
                referrerpolicy="origin">
            </iframe>
            <script>
                (function () {
                    var frame = document.getElementById("paytr-frame");
                    if (!frame) return;

                    function sendToApp(payload) {
                        try {
                            if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === "function") {
                                window.ReactNativeWebView.postMessage(JSON.stringify(payload));
                            }
                        } catch (error) {}
                    }

                    frame.addEventListener("load", function () {
                        try {
                            var currentUrl = frame.contentWindow.location.href || "";
                            if (currentUrl.indexOf("paytr-response.php") === -1) {
                                return;
                            }

                            var parsed = new URL(currentUrl);
                            sendToApp({
                                type: "paytr_result",
                                url: currentUrl,
                                status: parsed.searchParams.get("status") || "pending",
                                session: parsed.searchParams.get("session") || "",
                                merchant_oid: parsed.searchParams.get("merchant_oid") || "",
                            });
                        } catch (error) {
                            // Cross-origin olduğu sürece sessiz kal; response sayfasına dönünce tekrar erişilebilir olacak.
                        }
                    });
                })();
            </script>
        <?php else: ?>
            <div class="error-wrap">
                <section class="error-card">
                    <h2>Odeme ekrani acilamadi</h2>
                    <p>PayTR checkout adresi eksik veya gecersiz. Oturumu tekrar baslatip yeniden dene.</p>
                </section>
            </div>
        <?php endif; ?>
    </main>
</body>
</html>
