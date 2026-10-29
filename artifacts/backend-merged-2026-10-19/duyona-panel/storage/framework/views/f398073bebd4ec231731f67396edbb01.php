<!DOCTYPE html>
<html lang="tr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Duyona</title>
    <style>
      @import url("https://fonts.googleapis.com/css2?family=Manrope:wght@300;400;500;600;700;800&family=Playfair+Display:wght@500;600;700&display=swap");
      :root {
        --bg: #f7f2ef;
        --ink: #2b1a14;
        --muted: #7a5a50;
        --primary: #b55239;
        --primary-2: #c86c53;
        --card: #ffffff;
        --line: #eed9d1;
        --shadow: 0 18px 45px rgba(49, 24, 17, 0.08);
      }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: "Manrope", system-ui, -apple-system, sans-serif; color: var(--ink); background: #f8f4f2; }
      a { text-decoration: none; color: inherit; }
      .container { width: min(1200px, 92vw); margin: 0 auto; }

      .topbar { background: #101315; color: #fff; font-size: 12px; padding: 8px 0; }
      .topbar .container { display: flex; justify-content: space-between; align-items: center; }

      .nav { display: flex; align-items: center; justify-content: space-between; padding: 18px 0; position: sticky; top: 0; background: rgba(248,244,242,0.95); backdrop-filter: blur(8px); z-index: 10; }
      .logo { display: flex; align-items: center; gap: 10px; font-weight: 700; }
      .logo-dot { width: 10px; height: 10px; border-radius: 999px; background: var(--primary); box-shadow: 0 0 0 6px rgba(181,82,57,0.18); }
      .nav-links { display: flex; gap: 18px; color: #5c3e35; font-weight: 600; }
      .cta { display: inline-flex; align-items: center; gap: 10px; padding: 10px 20px; border-radius: 999px; background: var(--primary); color: #fff; font-weight: 700; }
      .outline { border: 1px solid var(--line); background: #fff; color: var(--primary); }

      .hero { margin-top: 18px; border-radius: 24px; overflow: hidden; background: #111; box-shadow: var(--shadow); }
      .hero-inner { display: grid; grid-template-columns: 1.2fr 1fr; min-height: 360px; }
      .hero-left { padding: 36px; color: #fff; background: linear-gradient(120deg, rgba(9,12,14,0.95), rgba(9,12,14,0.55)), url("https://images.unsplash.com/photo-1527137342181-19aab11a8ee8?q=80&w=1600&auto=format&fit=crop") center/cover no-repeat; }
      .hero-left h1 { font-family: "Playfair Display", serif; font-size: 38px; margin: 0 0 12px; }
      .hero-left p { margin: 0 0 18px; opacity: 0.9; line-height: 1.7; }
      .hero-right { background: url("https://images.unsplash.com/photo-1551601651-2a8555f1a136?q=80&w=1200&auto=format&fit=crop") center/cover no-repeat; position: relative; }
      .hero-chip { position: absolute; top: 18px; left: 18px; background: #ffffff; color: var(--primary); padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
      .hero-cta { display: inline-flex; align-items: center; gap: 10px; padding: 10px 18px; border-radius: 999px; background: #fff; color: var(--primary); font-weight: 700; }

      .feature-row { margin: -24px auto 30px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
      .feature { background: #fff; border: 1px solid var(--line); border-radius: 14px; padding: 14px; box-shadow: 0 10px 20px rgba(40,20,12,0.06); }
      .feature h4 { margin: 0 0 6px; }

      .section { padding: 30px 0; }
      .section h2 { font-family: "Playfair Display", serif; font-size: 28px; margin: 0 0 10px; }
      .muted { color: var(--muted); }

      .split { display: grid; grid-template-columns: 1.2fr 1fr; gap: 22px; align-items: center; }
      .card { background: #fff; border: 1px solid var(--line); border-radius: 16px; padding: 16px; }
      .big-word { font-weight: 800; letter-spacing: 6px; font-size: 36px; text-align: center; margin: 40px 0 10px; color: #173c3a; }

      .service-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
      .service-card img { width: 100%; height: 160px; object-fit: cover; border-radius: 14px; }

      .dark-cta { background: #0f1214; color: #fff; border-radius: 22px; padding: 22px; display: grid; grid-template-columns: 1.2fr 1fr; gap: 18px; align-items: center; }
      .form-card { background: #fff; color: #111; border-radius: 18px; padding: 16px; }

      .mentor-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
      .mentor { background: #fff; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
      .mentor img { width: 100%; height: 140px; object-fit: cover; display: block; }
      .mentor span { display: block; padding: 10px; font-weight: 600; }

      .testimonial { display: grid; grid-template-columns: 1.3fr 1fr; gap: 16px; }

      .pricing { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
      .price { background: #fff; border: 1px solid var(--line); border-radius: 18px; padding: 16px; }
      .price.active { background: #1c1b1a; color: #fff; border-color: #1c1b1a; }

      .showcase { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
      .showcase-card { background: #fff; border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
      .showcase-card img { width: 100%; height: 160px; object-fit: cover; }

      .blog-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }

      .footer { background: #101315; color: #c7b9b2; padding: 30px 0; margin-top: 30px; }
      .footer .container { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap: 18px; }

      @media (max-width: 960px) {
        .hero-inner, .split, .dark-cta, .testimonial { grid-template-columns: 1fr; }
        .feature-row, .service-grid, .pricing, .showcase, .blog-grid, .mentor-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      }
      @media (max-width: 640px) {
        .feature-row, .service-grid, .pricing, .showcase, .blog-grid, .mentor-row { grid-template-columns: 1fr; }
        .big-word { font-size: 24px; letter-spacing: 4px; }
      }
    </style>
  </head>
  <body>
    <div class="topbar">
      <div class="container">
        <div>Duyona Klinik Destek Platformu</div>
        <div>info@duyona.com · 0 (312) 000 00 00</div>
      </div>
    </div>

    <div class="container">
      <nav class="nav">
        <div class="logo"><span class="logo-dot"></span>Duyona</div>
        <div class="nav-links">
          <a href="#hakkimizda">Hakkımızda</a>
          <a href="#hizmetler">Hizmetler</a>
          <a href="#uzmanlar">Uzmanlar</a>
          <a href="#fiyatlar">Planlar</a>
        </div>
        <a class="cta" href="/psikolog">Giriş Yap</a>
      </nav>

      <section class="hero">
        <div class="hero-inner">
          <div class="hero-left">
            <h1>Klinik Terapi & Danışmanlık</h1>
            <p>
              Duyona, güvenli eşleşme ve uzman destek akışlarını birleştirir.
              Kullanıcılar için sade, yöneticiler için tam kontrol.
            </p>
            <div class="hero-actions">
              <a class="hero-cta" href="/psikolog">Yönetim Paneli</a>
              <a class="hero-cta outline" href="#hizmetler">Hizmetleri İncele</a>
            </div>
          </div>
          <div class="hero-right">
            <span class="hero-chip">Onaylı Uzmanlar</span>
          </div>
        </div>
      </section>

      <div class="feature-row">
        <div class="feature">
          <h4>Deneyimli Uzmanlar</h4>
          <p class="muted">Psikolog profilleri ve sertifika doğrulama.</p>
        </div>
        <div class="feature">
          <h4>Akıllı Eşleşme</h4>
          <p class="muted">Karşılıklı onaylı kamera/voice akışı.</p>
        </div>
        <div class="feature">
          <h4>Gizlilik & Güvenlik</h4>
          <p class="muted">Moderasyon ve güvenli oturum yönetimi.</p>
        </div>
      </div>

      <section id="hakkimizda" class="section">
        <div class="split">
          <div>
            <h2>Kanıta Dayalı Psikolojik Destek</h2>
            <p class="muted">
              Duyona, bilimsel temelli yöntemleri güvenli dijital deneyimle birleştirir.
              Eşleşme, randevu ve içerik akışları tek bir yönetim panelinde toplanır.
            </p>
            <div class="card" style="margin-top:14px;">
              <strong>Başarı Oranı</strong>
              <p class="muted" style="margin:6px 0 0;">Eşleşmelerin %88'i başarılı görüşmeyle sonuçlanır.</p>
            </div>
          </div>
          <div class="card">
            <img src="https://images.unsplash.com/photo-1545239351-1141bd82e8a6?q=80&w=900&auto=format&fit=crop" style="width:100%; height: 220px; object-fit: cover; border-radius: 12px;" alt="Terapi" />
          </div>
        </div>
      </section>

      <div class="big-word">WELLNESS · DUYONA</div>

      <section id="hizmetler" class="section">
        <h2>Hizmetler</h2>
        <p class="muted">Görüşme, eşleşme ve uzman desteği için güçlü bir altyapı.</p>
        <div class="service-grid">
          <div class="card service-card">
            <img src="https://images.unsplash.com/photo-1516302752625-fcc3c50ae61f?q=80&w=900&auto=format&fit=crop" alt="" />
            <h4>Random Eşleşme</h4>
            <p class="muted">Gölge Sohbet modülü ile güvenli görüşme.</p>
          </div>
          <div class="card service-card">
            <img src="https://images.unsplash.com/photo-1521791136064-7986c2920216?q=80&w=900&auto=format&fit=crop" alt="" />
            <h4>Uzman Desteği</h4>
            <p class="muted">Psikolog profilleri ve randevu yönetimi.</p>
          </div>
          <div class="card service-card">
            <img src="https://images.unsplash.com/photo-1525182008055-f88b95ff7980?q=80&w=900&auto=format&fit=crop" alt="" />
            <h4>İçerik Yönetimi</h4>
            <p class="muted">Soru havuzu, post ve kurs içerikleri.</p>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="dark-cta">
          <div>
            <h3 style="margin-top:0;">İletişim & Randevu</h3>
            <p class="muted" style="color:#c8c8c8;">Uzmanlarla hızlıca iletişime geçin, uygun saatlerde görüşme planlayın.</p>
            <ul style="padding-left:16px; margin: 12px 0 0; color:#d6d1cf;">
              <li>Güvenli görüşme akışı</li>
              <li>Karşılıklı kamera onayı</li>
              <li>Akıllı buz kırıcı sorular</li>
            </ul>
          </div>
          <div class="form-card">
            <strong>İletişim Formu</strong>
            <p class="muted" style="font-size:12px;">Sizi arayalım.</p>
            <div style="display:grid; gap:10px; margin-top:10px;">
              <input placeholder="Ad Soyad" style="padding:10px; border-radius:10px; border:1px solid #eee;" />
              <input placeholder="Telefon" style="padding:10px; border-radius:10px; border:1px solid #eee;" />
              <button style="padding:10px; border-radius:10px; border:none; background: var(--primary); color:#fff; font-weight:700;">Gönder</button>
            </div>
          </div>
        </div>
      </section>

      <section id="uzmanlar" class="section">
        <h2>Uzmanlarımız</h2>
        <p class="muted">Alanında deneyimli psikologlar ve danışmanlar.</p>
        <div class="mentor-row">
          <div class="mentor"><img src="https://images.unsplash.com/photo-1544723795-3fb6469f5b39?q=80&w=600&auto=format&fit=crop" alt="" /><span>Dr. Selin Aksoy</span></div>
          <div class="mentor"><img src="https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=600&auto=format&fit=crop" alt="" /><span>Dr. Emre Karaca</span></div>
          <div class="mentor"><img src="https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?q=80&w=600&auto=format&fit=crop" alt="" /><span>Dr. Zeynep Kaya</span></div>
          <div class="mentor"><img src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=600&auto=format&fit=crop" alt="" /><span>Dr. Cem Uçar</span></div>
          <div class="mentor"><img src="https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=600&auto=format&fit=crop" alt="" /><span>Dr. Ece Gür</span></div>
        </div>
      </section>

      <section class="section">
        <div class="testimonial">
          <div class="card">
            <img src="https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=1000&auto=format&fit=crop" style="width:100%; height: 200px; object-fit: cover; border-radius: 12px;" alt="" />
          </div>
          <div class="card">
            <h3 style="margin-top:0;">Danışanlarımız ne diyor?</h3>
            <p class="muted">"Duyona'nın güvenli eşleşme sistemi sayesinde kendimi rahat hissettim."</p>
          </div>
        </div>
      </section>

      <section id="fiyatlar" class="section">
        <h2>Planlar</h2>
        <p class="muted">Kurumunuz için uygun paketi seçin.</p>
        <div class="pricing">
          <div class="price"><h4>Başlangıç</h4><h3>₺27 / ay</h3><p class="muted">Temel yönetim paneli.</p></div>
          <div class="price active"><h4>Standart</h4><h3>₺44 / ay</h3><p>Randevu + eşleşme modülleri.</p></div>
          <div class="price"><h4>Premium</h4><h3>₺99 / ay</h3><p class="muted">Özel destek ve raporlama.</p></div>
        </div>
      </section>

      <section class="section">
        <div class="big-word">DUYONA · SHOWCASE</div>
        <div class="showcase">
          <div class="showcase-card"><img src="https://images.unsplash.com/photo-1517148815978-75f6acaaf32c?q=80&w=900&auto=format&fit=crop" alt="" /><div class="card" style="border:none;">Güvenli görüşme akışı</div></div>
          <div class="showcase-card"><img src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?q=80&w=900&auto=format&fit=crop" alt="" /><div class="card" style="border:none;">Uzman onay süreci</div></div>
          <div class="showcase-card"><img src="https://images.unsplash.com/photo-1521737604893-d14cc237f11d?q=80&w=900&auto=format&fit=crop" alt="" /><div class="card" style="border:none;">İçerik yönetimi</div></div>
        </div>
      </section>

      <section class="section">
        <h2>Yazılar & Rehberler</h2>
        <p class="muted">Zihin, davranış ve duygusal dayanıklılık için içerikler.</p>
        <div class="blog-grid">
          <div class="card"><h4>Kaygıyla başa çıkma</h4><p class="muted">Günlük pratikler ve nefes teknikleri.</p></div>
          <div class="card"><h4>İlişki yönetimi</h4><p class="muted">Sağlıklı iletişim için öneriler.</p></div>
          <div class="card"><h4>Duygusal farkındalık</h4><p class="muted">Kendini tanıma ve gelişim.</p></div>
        </div>
      </section>
    </div>

    <footer class="footer">
      <div class="container">
        <div>
          <div class="logo"><span class="logo-dot"></span>Duyona</div>
          <p style="margin:10px 0 0;">Güvenli eşleşme ve klinik destek platformu.</p>
        </div>
        <div>
          <strong>Kurumsal</strong>
          <p>Hakkımızda</p>
          <p>Gizlilik</p>
        </div>
        <div>
          <strong>Hizmetler</strong>
          <p>Eşleşme</p>
          <p>Uzmanlar</p>
        </div>
        <div>
          <strong>İletişim</strong>
          <p>info@duyona.com</p>
          <p>0 (312) 000 00 00</p>
        </div>
      </div>
    </footer>
  </body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/welcome.blade.php ENDPATH**/ ?>