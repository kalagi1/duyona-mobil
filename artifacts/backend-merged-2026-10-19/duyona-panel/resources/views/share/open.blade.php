<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="apple-itunes-app" content="app-id=6766045251, app-argument={{ $appUrl }}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Duyona">
  <meta property="og:title" content="{{ $title }}">
  <meta property="og:url" content="{{ $shareUrl }}">
  <title>{{ $title }}</title>
  <style>
    :root {
      color-scheme: light;
      --ink: #291f1c;
      --muted: #6d5750;
      --clay: #9c4531;
      --clay-dark: #813624;
      --line: #ecdcd3;
      --paper: #fffaf6;
    }

    * { box-sizing: border-box; }

    body {
      display: grid;
      place-items: center;
      min-height: 100vh;
      min-height: 100svh;
      margin: 0;
      padding: clamp(16px, 5vw, 64px);
      background: radial-gradient(ellipse at 18% 18%, #fffaf5 0, transparent 56%), #f3e7dc;
      color: var(--ink);
      font-family: system-ui, -apple-system, sans-serif;
    }

    main {
      display: grid;
      grid-template-columns: minmax(0, .85fr) minmax(0, 1.15fr);
      width: min(100%, 840px);
      overflow: hidden;
      border: 1px solid #e8d7cb;
      border-radius: 30px;
      background: var(--paper);
      box-shadow: 0 28px 64px -25px rgb(97 49 32 / 28%), 0 3px 8px rgb(97 49 32 / 5%);
    }

    .brand {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      min-height: 350px;
      padding: 30px;
      color: #fff5ec;
      background:
        radial-gradient(circle at 12% 104%, transparent 0 124px, #fff4 125px, transparent 126px 153px, #fff3 154px, transparent 155px 183px, #fff2 184px, transparent 185px),
        linear-gradient(155deg, #a84d36, #713021);
    }

    .brand img { display: block; width: 104px; height: auto; }

    .wordmark {
      font-family: "Baskerville", "Georgia", serif;
      font-size: 3.5rem;
      line-height: 1;
      letter-spacing: -.055em;
    }

    .content { align-self: center; padding: clamp(26px, 5vw, 54px); }

    h1 {
      margin: 0 0 26px;
      font-size: clamp(1.75rem, 4vw, 2.5rem);
      line-height: 1.1;
      font-weight: 730;
      letter-spacing: -.045em;
    }

    .open, .store {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      text-decoration: none;
    }

    .open {
      padding: 16px 18px;
      border-radius: 15px;
      background: var(--clay);
      color: white;
      font-weight: 700;
    }

    .downloads { margin-top: 28px; padding-top: 19px; border-top: 1px solid var(--line); }
    .downloads p { margin: 0 0 11px; color: var(--muted); font-size: .875rem; }
    nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }

    .store {
      min-height: 46px;
      padding: 10px 12px;
      border: 1px solid var(--line);
      border-radius: 12px;
      background: #fffdfb;
      color: var(--clay-dark);
      font-size: .875rem;
      font-weight: 650;
    }

    a:focus-visible { outline: 2px solid var(--clay-dark); outline-offset: 3px; }
    .open:hover { background: var(--clay-dark); }
    .store:hover { background: #f9eae1; }

    @media (max-width: 620px) {
      main { grid-template-columns: minmax(0, 1fr); max-width: 430px; border-radius: 24px; }
      .brand { flex-direction: row; gap: 14px; min-height: 0; padding: 26px 20px; }
      .brand img { width: 57px; }
      .wordmark { font-size: 2.5rem; }
      .content { padding: clamp(18px, 6vw, 30px); }
      h1 { margin-bottom: 20px; }
      .downloads { margin-top: 22px; padding-top: 15px; }
    }

    @media (max-width: 320px) {
      nav { grid-template-columns: minmax(0, 1fr); }
    }
  </style>
</head>
<body>
  <main>
    <div class="brand">
      <img src="{{ asset('assets/share/duyona-mark.png') }}" alt="" width="749" height="333">
      <span class="wordmark">Duyona</span>
    </div>
    <div class="content">
      <h1>{{ $title }}</h1>
      <a class="open" href="{{ $appUrl }}">Duyona’da aç <span aria-hidden="true">→</span></a>
      <div class="downloads">
        <p>Uygulama yüklü değil mi?</p>
        <nav aria-label="Duyona’yı indir">
          <a class="store" href="https://apps.apple.com/tr/app/duyona/id6766045251">App Store <span aria-hidden="true">↗</span></a>
          <a class="store" href="https://play.google.com/store/apps/details?id=com.duyonaPsyApp">Google Play <span aria-hidden="true">↗</span></a>
        </nav>
      </div>
    </div>
  </main>
</body>
</html>
