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
                  <div class="text"><p><a href="tel:<?php echo e($topbar['phone'] ?? ''); ?>"><?php echo e($topbar['phone'] ?? ''); ?></a></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-message"></i></div>
                  <div class="text"><p><a href="mailto:<?php echo e($topbar['email'] ?? ''); ?>"><?php echo e($topbar['email'] ?? ''); ?></a></p></div>
                </li>
              </ul>
              <div class="main-header__social">
                <?php $__currentLoopData = ($topbar['social_left'] ?? []); $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
                  <a href="<?php echo e($item['url']); ?>"><i class="<?php echo e($item['icon']); ?>"></i></a>
                <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
              </div>
            </div>
            <div class="main-header__logo">
              <a href="/"><img src="<?php echo e($header['logo'] ?? ''); ?>" alt="Duyona"></a>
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
                  <div class="text"><p><?php echo e($topbar['address'] ?? ''); ?></p></div>
                </li>
                <li>
                  <div class="icon"><i class="icon-back-in-time"></i></div>
                  <div class="text"><p><?php echo e($topbar['hours'] ?? ''); ?></p></div>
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
                    <li><a href="<?php echo e($item['url']); ?>"><?php echo e($item['label']); ?></a></li>
                  <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
                </ul>
              </div>
            </div>
            <div class="main-menu__right">
              <div class="main-menu__btn-box">
                <a href="<?php echo e($header['cta_url'] ?? '/psikolog'); ?>" class="thm-btn"><?php echo e($header['cta_label'] ?? 'Giriş Yap'); ?></a>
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
    <?php echo $__env->make('site.partials.footer', array_diff_key(get_defined_vars(), ['__data' => 1, '__path' => 1]))->render(); ?>
  </div>
</body>
</html>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/site/about.blade.php ENDPATH**/ ?>