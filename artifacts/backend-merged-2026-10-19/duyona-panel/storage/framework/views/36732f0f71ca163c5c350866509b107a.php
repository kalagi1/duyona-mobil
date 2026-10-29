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
  <?php echo $__env->make('site.partials.footer-styles', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
  <style>
    :root {
      --duyona-text: <?php echo e($theme['text'] ?? '#2b1a14'); ?>;
      --duyona-muted: <?php echo e($theme['muted'] ?? '#7a5a50'); ?>;
      --duyona-heading: <?php echo e($theme['heading'] ?? '#2b1a14'); ?>;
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
                  <div class="text"><p style="color: <?php echo e($topbar['phone_color'] ?? ''); ?>"><a style="color: <?php echo e($topbar['phone_color'] ?? ''); ?>" href="tel:<?php echo e($topbar['phone'] ?? ''); ?>"><?php echo e($topbar['phone'] ?? ''); ?></a></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-message"></i></div>
                  <div class="text"><p style="color: <?php echo e($topbar['email_color'] ?? ''); ?>"><a style="color: <?php echo e($topbar['email_color'] ?? ''); ?>" href="mailto:<?php echo e($topbar['email'] ?? ''); ?>"><?php echo e($topbar['email'] ?? ''); ?></a></p></div>
                </li>
              </ul>
              <div class="main-header__social">
                <?php $__currentLoopData = ($topbar['social_left'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                  <a href="<?php echo e($item['url']); ?>"><i class="<?php echo e($item['icon']); ?>"></i></a>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
              </div>
            </div>
            <div class="main-header__logo">
              <a href="#hero"><img src="<?php echo e($header['logo'] ?? ''); ?>" alt="Duyona"></a>
            </div>
            <div class="main-header__top-right">
              <div class="main-header__social-two">
                <?php $__currentLoopData = ($topbar['social_right'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                  <a href="<?php echo e($item['url']); ?>"><i class="<?php echo e($item['icon']); ?>"></i></a>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
              </div>
              <ul class="list-unstyled main-header__contact-list-two">
                <li>
                  <div class="icon"><i class="icon-location"></i></div>
                  <div class="text"><p style="color: <?php echo e($topbar['address_color'] ?? ''); ?>"><?php echo e($topbar['address'] ?? ''); ?></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-back-in-time"></i></div>
                  <div class="text"><p style="color: <?php echo e($topbar['hours_color'] ?? ''); ?>"><?php echo e($topbar['hours'] ?? ''); ?></p></div>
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
                  <?php $__currentLoopData = ($header['menu'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                    <li><a style="color: <?php echo e($item['label_color'] ?? ''); ?>" href="<?php echo e($item['url']); ?>"><?php echo e($item['label']); ?></a></li>
                  <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                </ul>
              </div>
            </div>
            <div class="main-menu__right">
              <div class="main-menu__btn-box">
                <a href="<?php echo e($header['cta_url'] ?? '/psikolog'); ?>" class="thm-btn" style="color: <?php echo e($header['cta_label_color'] ?? ''); ?>"><?php echo e($header['cta_label'] ?? 'Giriş Yap'); ?></a>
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
              <div class="image-layer" style="background-image: url('<?php echo e($hero['background'] ?? ''); ?>');"></div>
              <div class="container">
                <div class="main-slider__content">
                  <h2 class="main-slider__title" style="color: <?php echo e($hero['title_color'] ?? ''); ?>"><?php echo e($hero['title'] ?? ''); ?></h2>
                  <p class="main-slider__text" style="color: <?php echo e($hero['subtitle_color'] ?? ''); ?>"><?php echo e($hero['subtitle'] ?? ''); ?></p>
                  <div class="main-slider__btn-box">
                    <a href="<?php echo e($hero['primary_url'] ?? '/psikolog'); ?>" class="thm-btn" style="color: <?php echo e($hero['primary_label_color'] ?? ''); ?>"><?php echo e($hero['primary_label'] ?? ''); ?></a>
                    <a href="<?php echo e($hero['secondary_url'] ?? '#services'); ?>" class="thm-btn thm-btn--two" style="color: <?php echo e($hero['secondary_label_color'] ?? ''); ?>"><?php echo e($hero['secondary_label'] ?? ''); ?></a>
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
          <?php $__currentLoopData = $features; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <div class="col-xl-4 col-lg-4">
              <div class="feature-one__single">
                <?php if(!empty($item['image'])): ?>
                  <div class="feature-one__img">
                    <img src="<?php echo e($item['image']); ?>" alt="">
                  </div>
                <?php endif; ?>
                <h3 class="feature-one__title" style="color: <?php echo e($item['title_color'] ?? ''); ?>"><?php echo e($item['title']); ?></h3>
                <p class="feature-one__text" style="color: <?php echo e($item['text_color'] ?? ''); ?>"><?php echo e($item['text']); ?></p>
              </div>
            </div>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </div>
      </div>
    </section>

    <section class="about-one" id="about">
      <div class="container">
        <div class="row">
          <div class="col-xl-6">
            <div class="about-one__left">
              <div class="about-one__img">
                <img src="<?php echo e($about['image'] ?? ''); ?>" alt="">
              </div>
            </div>
          </div>
          <div class="col-xl-6">
            <div class="about-one__right">
              <h2 class="section-title__title" style="color: <?php echo e($about['title_color'] ?? ''); ?>"><?php echo e($about['title'] ?? ''); ?></h2>
              <p class="about-one__text" style="color: <?php echo e($about['text_color'] ?? ''); ?>"><?php echo e($about['text'] ?? ''); ?></p>
              <div class="about-one__points">
                <?php $__currentLoopData = ($about['stats'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $stat): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                  <div class="about-one__points-single">
                    <h3 style="color: <?php echo e($stat['value_color'] ?? ''); ?>"><?php echo e($stat['value']); ?></h3>
                    <p style="color: <?php echo e($stat['label_color'] ?? ''); ?>"><?php echo e($stat['label']); ?></p>
                  </div>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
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
          <?php $__currentLoopData = $services; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $service): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <div class="col-xl-4 col-lg-4">
              <div class="services-one__single">
                <div class="services-one__img">
                  <img src="<?php echo e($service['image']); ?>" alt="">
                </div>
                <div class="services-one__content">
                  <h3 style="color: <?php echo e($service['title_color'] ?? ''); ?>"><?php echo e($service['title']); ?></h3>
                  <p style="color: <?php echo e($service['text_color'] ?? ''); ?>"><?php echo e($service['text']); ?></p>
                </div>
              </div>
            </div>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </div>
      </div>
    </section>

    <section class="cta-one cta-one--duyona" style="padding: 50px;">
      <div class="container">
        <div class="cta-one__inner">
          <div class="cta-one__left">
            <h2 style="color: <?php echo e($cta['title_color'] ?? ''); ?>"><?php echo e($cta['title'] ?? ''); ?></h2>
            <p style="color: <?php echo e($cta['text_color'] ?? ''); ?>"><?php echo e($cta['text'] ?? ''); ?></p>
            <ul class="list-unstyled cta-one__points">
              <?php $__currentLoopData = ($cta['bullets'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $bullet): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                <li style="color: <?php echo e($cta['bullets_color'][$loop->index] ?? ''); ?>">
                  <span class="cta-one__bullet-dot"></span>
                  <?php echo e($bullet); ?>

                </li>
              <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
            </ul>
          </div>
          <div class="cta-one__right">
            <div class="cta-one__form cta-one__form--contact">
              <h4 style="color: <?php echo e($cta['form_title_color'] ?? ''); ?>"><?php echo e($cta['form_title'] ?? ''); ?></h4>
              <p style="color: <?php echo e($cta['form_note_color'] ?? ''); ?>"><?php echo e($cta['form_note'] ?? ''); ?></p>
              <form action="#" method="post" class="contact-form">
                <input type="text" name="name" placeholder="Ad Soyad" required>
                <input type="email" name="email" placeholder="E-posta" required>
                <textarea name="message" placeholder="Mesajınız" rows="4" required></textarea>
                <button type="submit" class="thm-btn" style="color: <?php echo e($cta['button_color'] ?? ''); ?>"><?php echo e($cta['button'] ?? 'Gönder'); ?></button>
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
              <img src="<?php echo e($testimonial['image'] ?? ''); ?>" alt="">
            </div>
          </div>
          <div class="col-xl-6">
            <div class="testimonial-one__content">
              <p style="color: <?php echo e($testimonial['quote_color'] ?? ''); ?>">“<?php echo e($testimonial['quote'] ?? ''); ?>”</p>
              <h3 style="color: <?php echo e($testimonial['name_color'] ?? ''); ?>"><?php echo e($testimonial['name'] ?? ''); ?></h3>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="faq-one" id="sss">
      <div class="container">
        <div class="section-title text-center">
          <h2 class="section-title__title" style="color: <?php echo e($faq['title_color'] ?? ''); ?>"><?php echo e($faq['title'] ?? 'Sıkça Sorulan Sorular'); ?></h2>
          <p class="section-title__tagline" style="color: <?php echo e($faq['subtitle_color'] ?? ''); ?>"><?php echo e($faq['subtitle'] ?? ''); ?></p>
        </div>
        <div class="faq-one__list">
          <?php $__currentLoopData = ($faq['items'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $index => $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <details class="faq-one__item" <?php echo e($index === 0 ? 'open' : ''); ?>>
              <summary style="color: <?php echo e($item['question_color'] ?? ''); ?>">
                <span><?php echo e($item['question'] ?? ''); ?></span>
                <i class="faq-one__icon"></i>
              </summary>
              <div class="faq-one__content">
                <p style="color: <?php echo e($item['answer_color'] ?? ''); ?>"><?php echo e($item['answer'] ?? ''); ?></p>
              </div>
            </details>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </div>
      </div>
    </section>

    <?php echo $__env->make('site.partials.footer', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
  </div>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/site/index.blade.php ENDPATH**/ ?>