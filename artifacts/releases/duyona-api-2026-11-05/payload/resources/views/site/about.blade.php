<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Duyona</title>
  <link rel="stylesheet" href="/duyona-site/assets/vendors/bootstrap/css/bootstrap.min.css" />
  <link rel="stylesheet" href="/duyona-site/assets/vendors/animate/animate.min.css" />
  <link rel="stylesheet" href="/duyona-site/assets/vendors/fontawesome/css/all.min.css" />
  <link rel="stylesheet" href="/duyona-site/assets/vendors/meciy-icons/style.css" />
  <link rel="stylesheet" href="/duyona-site/assets/vendors/owl-carousel/owl.carousel.min.css" />
  <link rel="stylesheet" href="/duyona-site/assets/vendors/owl-carousel/owl.theme.default.min.css" />
  <link rel="stylesheet" href="/duyona-site/assets/css/meciy.css" />
  <link rel="stylesheet" href="/duyona-site/assets/css/meciy-responsive.css" />
  @include('site.partials.footer-styles')
  <style>
    :root {
      --duyona-text: {{ $theme['text'] ?? '#2b1a14' }};
      --duyona-muted: {{ $theme['muted'] ?? '#7a5a50' }};
      --duyona-heading: {{ $theme['heading'] ?? '#2b1a14' }};
    }
    body { color: var(--duyona-text); }
    .section-title__title { color: var(--duyona-heading); }
    .about-one__text { color: var(--duyona-muted); }
  </style>
</head>
<body>
  <div class="page-wrapper">
    <header class="main-header">
      <div class="main-header__top">
        <div class="main-header__top-wrapper">
          <div class="main-header__top-inner">
            <div class="main-header__top-left">
              <ul class="list-unstyled main-header__contact-list">
                <li>
                  <div class="icon"><i class="icon-phone-call"></i></div>
                  <div class="text"><p><a href="tel:{{ $topbar['phone'] ?? '' }}">{{ $topbar['phone'] ?? '' }}</a></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-message"></i></div>
                  <div class="text"><p><a href="mailto:{{ $topbar['email'] ?? '' }}">{{ $topbar['email'] ?? '' }}</a></p></div>
                </li>
              </ul>
              <div class="main-header__social">
                @foreach (($topbar['social_left'] ?? []) as $item)
                  <a href="{{ $item['url'] }}"><i class="{{ $item['icon'] }}"></i></a>
                @endforeach
              </div>
            </div>
            <div class="main-header__logo">
              <a href="/"><img src="{{ $header['logo'] ?? '' }}" alt="Duyona"></a>
            </div>
            <div class="main-header__top-right">
              <div class="main-header__social-two">
                @foreach (($topbar['social_right'] ?? []) as $item)
                  <a href="{{ $item['url'] }}"><i class="{{ $item['icon'] }}"></i></a>
                @endforeach
              </div>
              <ul class="list-unstyled main-header__contact-list-two">
                <li>
                  <div class="icon"><i class="icon-location"></i></div>
                  <div class="text"><p>{{ $topbar['address'] ?? '' }}</p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-back-in-time"></i></div>
                  <div class="text"><p>{{ $topbar['hours'] ?? '' }}</p></div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <nav class="main-menu">
        <div class="main-menu__wrapper">
          <div class="main-menu__wrapper-inner">
            <div class="main-menu__left">
              <div class="main-menu__main-menu-box">
                <a href="#" class="mobile-nav__toggler"><i class="fa fa-bars"></i></a>
                <ul class="main-menu__list">
                  @foreach (($header['menu'] ?? []) as $item)
                    <li><a href="{{ $item['url'] }}">{{ $item['label'] }}</a></li>
                  @endforeach
                </ul>
              </div>
            </div>
            <div class="main-menu__right">
              <div class="main-menu__btn-box">
                <a href="{{ $header['cta_url'] ?? '/psikolog' }}" class="thm-btn">{{ $header['cta_label'] ?? 'Giriş Yap' }}</a>
              </div>
            </div>
          </div>
        </div>
      </nav>
    </header>

    <section class="about-one" id="about">
      <div class="container">
        <div class="row">
          <div class="col-xl-6">
            <div class="about-one__left">
              <div class="about-one__img">
                <img src="{{ $about['image'] ?? '' }}" alt="">
              </div>
            </div>
          </div>
          <div class="col-xl-6">
            <div class="about-one__right">
              <h2 class="section-title__title" style="color: {{ $about['title_color'] ?? '' }}">{{ $about['title'] ?? '' }}</h2>
              <p class="about-one__text" style="color: {{ $about['text_color'] ?? '' }}">{{ $about['text'] ?? '' }}</p>
              <div class="about-one__points">
                @foreach (($about['stats'] ?? []) as $stat)
                  <div class="about-one__points-single">
                    <h3 style="color: {{ $stat['value_color'] ?? '' }}">{{ $stat['value'] }}</h3>
                    <p style="color: {{ $stat['label_color'] ?? '' }}">{{ $stat['label'] }}</p>
                  </div>
                @endforeach
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
    @include('site.partials.footer')
  </div>
</body>
</html>
