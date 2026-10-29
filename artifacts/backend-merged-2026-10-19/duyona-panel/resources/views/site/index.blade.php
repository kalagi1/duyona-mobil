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
    .section-title__title,
    .main-slider__title,
    .feature-one__title,
    .services-one__content h3,
    .team-one__content h3,
    .pricing-one__single h3,
    .pricing-one__single h2,
    .portfolio-one__single h3 {
      color: var(--duyona-heading);
    }
    .about-one__text,
    .feature-one__text,
    .services-one__content p,
    .testimonial-one__content p,
    .blog-one__content p {
      color: var(--duyona-muted);
    }
    .main-slider .swiper-slide {
      opacity: 1 !important;
      visibility: visible !important;
    }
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
                  <div class="text"><p style="color: {{ $topbar['phone_color'] ?? '' }}"><a style="color: {{ $topbar['phone_color'] ?? '' }}" href="tel:{{ $topbar['phone'] ?? '' }}">{{ $topbar['phone'] ?? '' }}</a></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-message"></i></div>
                  <div class="text"><p style="color: {{ $topbar['email_color'] ?? '' }}"><a style="color: {{ $topbar['email_color'] ?? '' }}" href="mailto:{{ $topbar['email'] ?? '' }}">{{ $topbar['email'] ?? '' }}</a></p></div>
                </li>
              </ul>
              <div class="main-header__social">
                @foreach (($topbar['social_left'] ?? []) as $item)
                  <a href="{{ $item['url'] }}"><i class="{{ $item['icon'] }}"></i></a>
                @endforeach
              </div>
            </div>
            <div class="main-header__logo">
              <a href="#hero"><img src="{{ $header['logo'] ?? '' }}" alt="Duyona"></a>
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
                  <div class="text"><p style="color: {{ $topbar['address_color'] ?? '' }}">{{ $topbar['address'] ?? '' }}</p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-back-in-time"></i></div>
                  <div class="text"><p style="color: {{ $topbar['hours_color'] ?? '' }}">{{ $topbar['hours'] ?? '' }}</p></div>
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
                    <li><a style="color: {{ $item['label_color'] ?? '' }}" href="{{ $item['url'] }}">{{ $item['label'] }}</a></li>
                  @endforeach
                </ul>
              </div>
            </div>
            <div class="main-menu__right">
              <div class="main-menu__btn-box">
                <a href="{{ $header['cta_url'] ?? '/psikolog' }}" class="thm-btn" style="color: {{ $header['cta_label_color'] ?? '' }}">{{ $header['cta_label'] ?? 'Giriş Yap' }}</a>
              </div>
            </div>
          </div>
        </div>
      </nav>
    </header>

    <section class="main-slider" id="hero">
      <div class="main-slider__one">
        <div class="swiper-container">
          <div class="swiper-wrapper">
            <div class="swiper-slide">
              <div class="image-layer" style="background-image: url('{{ $hero['background'] ?? '' }}');"></div>
              <div class="container">
                <div class="main-slider__content">
                  <h2 class="main-slider__title" style="color: {{ $hero['title_color'] ?? '' }}">{{ $hero['title'] ?? '' }}</h2>
                  <p class="main-slider__text" style="color: {{ $hero['subtitle_color'] ?? '' }}">{{ $hero['subtitle'] ?? '' }}</p>
                  <div class="main-slider__btn-box">
                    <a href="{{ $hero['primary_url'] ?? '/psikolog' }}" class="thm-btn" style="color: {{ $hero['primary_label_color'] ?? '' }}">{{ $hero['primary_label'] ?? '' }}</a>
                    <a href="{{ $hero['secondary_url'] ?? '#services' }}" class="thm-btn thm-btn--two" style="color: {{ $hero['secondary_label_color'] ?? '' }}">{{ $hero['secondary_label'] ?? '' }}</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="feature-one">
      <div class="container">
        <div class="row">
          @foreach ($features as $item)
            <div class="col-xl-4 col-lg-4">
              <div class="feature-one__single">
                @if (!empty($item['image']))
                  <div class="feature-one__img">
                    <img src="{{ $item['image'] }}" alt="">
                  </div>
                @endif
                <h3 class="feature-one__title" style="color: {{ $item['title_color'] ?? '' }}">{{ $item['title'] }}</h3>
                <p class="feature-one__text" style="color: {{ $item['text_color'] ?? '' }}">{{ $item['text'] }}</p>
              </div>
            </div>
          @endforeach
        </div>
      </div>
    </section>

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

    <section class="services-one" id="services">
      <div class="container">
        <div class="section-title text-center">
          <h2 class="section-title__title">Hizmetler</h2>
        </div>
        <div class="row">
          @foreach ($services as $service)
            <div class="col-xl-4 col-lg-4">
              <div class="services-one__single">
                <div class="services-one__img">
                  <img src="{{ $service['image'] }}" alt="">
                </div>
                <div class="services-one__content">
                  <h3 style="color: {{ $service['title_color'] ?? '' }}">{{ $service['title'] }}</h3>
                  <p style="color: {{ $service['text_color'] ?? '' }}">{{ $service['text'] }}</p>
                </div>
              </div>
            </div>
          @endforeach
        </div>
      </div>
    </section>

    <section class="cta-one cta-one--duyona" style="padding: 50px;">
      <div class="container">
        <div class="cta-one__inner">
          <div class="cta-one__left">
            <h2 style="color: {{ $cta['title_color'] ?? '' }}">{{ $cta['title'] ?? '' }}</h2>
            <p style="color: {{ $cta['text_color'] ?? '' }}">{{ $cta['text'] ?? '' }}</p>
            <ul class="list-unstyled cta-one__points">
              @foreach (($cta['bullets'] ?? []) as $bullet)
                <li style="color: {{ $cta['bullets_color'][$loop->index] ?? '' }}">
                  <span class="cta-one__bullet-dot"></span>
                  {{ $bullet }}
                </li>
              @endforeach
            </ul>
          </div>
          <div class="cta-one__right">
            <div class="cta-one__form cta-one__form--contact">
              <h4 style="color: {{ $cta['form_title_color'] ?? '' }}">{{ $cta['form_title'] ?? '' }}</h4>
              <p style="color: {{ $cta['form_note_color'] ?? '' }}">{{ $cta['form_note'] ?? '' }}</p>
              <form action="#" method="post" class="contact-form">
                <input type="text" name="name" placeholder="Ad Soyad" required>
                <input type="email" name="email" placeholder="E-posta" required>
                <textarea name="message" placeholder="Mesajınız" rows="4" required></textarea>
                <button type="submit" class="thm-btn" style="color: {{ $cta['button_color'] ?? '' }}">{{ $cta['button'] ?? 'Gönder' }}</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="testimonial-one">
      <div class="container">
        <div class="row" style="align-items: center;">
          <div class="col-xl-6">
            <div class="testimonial-one__img">
              <img src="{{ $testimonial['image'] ?? '' }}" alt="">
            </div>
          </div>
          <div class="col-xl-6">
            <div class="testimonial-one__content">
              <p style="color: {{ $testimonial['quote_color'] ?? '' }}">“{{ $testimonial['quote'] ?? '' }}”</p>
              <h3 style="color: {{ $testimonial['name_color'] ?? '' }}">{{ $testimonial['name'] ?? '' }}</h3>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="faq-one" id="sss">
      <div class="container">
        <div class="section-title text-center">
          <h2 class="section-title__title" style="color: {{ $faq['title_color'] ?? '' }}">{{ $faq['title'] ?? 'Sıkça Sorulan Sorular' }}</h2>
          <p class="section-title__tagline" style="color: {{ $faq['subtitle_color'] ?? '' }}">{{ $faq['subtitle'] ?? '' }}</p>
        </div>
        <div class="faq-one__list">
          @foreach (($faq['items'] ?? []) as $index => $item)
            <details class="faq-one__item" {{ $index === 0 ? 'open' : '' }}>
              <summary style="color: {{ $item['question_color'] ?? '' }}">
                <span>{{ $item['question'] ?? '' }}</span>
                <i class="faq-one__icon"></i>
              </summary>
              <div class="faq-one__content">
                <p style="color: {{ $item['answer_color'] ?? '' }}">{{ $item['answer'] ?? '' }}</p>
              </div>
            </details>
          @endforeach
        </div>
      </div>
    </section>

    @include('site.partials.footer')
  </div>
</body>
</html>
