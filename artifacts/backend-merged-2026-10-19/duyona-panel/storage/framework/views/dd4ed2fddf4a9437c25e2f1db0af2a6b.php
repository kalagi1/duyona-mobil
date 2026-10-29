<?php
  $quickLinks = $footer['quick_links'] ?? ($footer['columns'][0]['links'] ?? []);
  $legalLinks = $footer['legal_links'] ?? ($footer['columns'][1]['links'] ?? []);
  $social = $footer['social'] ?? [];
  $topSocial = collect(array_merge($topbar['social_left'] ?? [], $topbar['social_right'] ?? []));
  $socialFallback = [
    'instagram' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'instagram')), 'url', ''),
    'twitter' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'twitter') || str_contains(strtolower((string)($x['icon'] ?? '')), 'x-twitter')), 'url', ''),
    'facebook' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'facebook')), 'url', ''),
    'linkedin' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'linkedin')), 'url', ''),
    'youtube' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'youtube')), 'url', ''),
    'tiktok' => data_get($topSocial->first(fn ($x) => str_contains(strtolower((string)($x['icon'] ?? '')), 'tiktok')), 'url', ''),
  ];
  $toHref = function ($url) {
    $url = trim((string) $url);
    if ($url === '') return '';
    if (str_starts_with($url, 'http://') || str_starts_with($url, 'https://') || str_starts_with($url, '#')) return $url;
    return 'https://' . $url;
  };
?>

<footer class="duyona-footer">
  <div class="container">
    <div class="row gy-4">
      <div class="col-xl-3 col-lg-6">
        <?php if(!empty($footer['logo']) || !empty($header['logo'])): ?>
          <img class="duyona-footer__logo" src="<?php echo e($footer['logo'] ?? $header['logo']); ?>" alt="Duyona">
        <?php endif; ?>
        <p class="duyona-footer__about"><?php echo e($footer['about'] ?? 'Duyona ile güvenli dijital destek yolculuğunu başlatın.'); ?></p>
      </div>

      <div class="col-xl-2 col-lg-3 col-md-6">
        <h4 class="duyona-footer__title"><?php echo e($footer['quick_title'] ?? 'Hızlı Bağlantılar'); ?></h4>
        <ul class="duyona-footer__links">
          <?php $__currentLoopData = $quickLinks; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <li><a href="<?php echo e($item['url'] ?? '#'); ?>"><?php echo e($item['label'] ?? ''); ?></a></li>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </ul>
      </div>

      <div class="col-xl-2 col-lg-3 col-md-6">
        <h4 class="duyona-footer__title"><?php echo e($footer['legal_title'] ?? 'Yasal'); ?></h4>
        <ul class="duyona-footer__links">
          <?php $__currentLoopData = $legalLinks; $__env->addLoop($__currentLoopData); foreach($__currentLoopData as $item): $__env->incrementLoopIndices(); $loop = $__env->getLastLoop(); ?>
            <li><a href="<?php echo e($item['url'] ?? '#'); ?>"><?php echo e($item['label'] ?? ''); ?></a></li>
          <?php endforeach; $__env->popLoop(); $loop = $__env->getLastLoop(); ?>
        </ul>
      </div>

      <div class="col-xl-3 col-lg-6">
        <h4 class="duyona-footer__title"><?php echo e($footer['contact_title'] ?? 'İletişim'); ?></h4>
        <ul class="duyona-footer__contact-list">
          <li class="duyona-footer__contact-item">
            <i class="fa-regular fa-envelope"></i>
            <a href="mailto:<?php echo e($footer['email'] ?? ''); ?>"><?php echo e($footer['email'] ?? ''); ?></a>
          </li>
          <li class="duyona-footer__contact-item">
            <i class="fa-solid fa-phone"></i>
            <a href="tel:<?php echo e(preg_replace('/\s+/', '', $footer['phone'] ?? '')); ?>"><?php echo e($footer['phone'] ?? ''); ?></a>
          </li>
          <li class="duyona-footer__contact-item">
            <i class="fa-solid fa-location-dot"></i>
            <span><?php echo e($footer['address'] ?? ''); ?></span>
          </li>
        </ul>
      </div>

      <div class="col-xl-2 col-lg-6">
        <h4 class="duyona-footer__title"><?php echo e($footer['cta_title'] ?? 'Bize Ulaşın'); ?></h4>
        <a class="duyona-footer__cta-btn" href="<?php echo e($footer['cta_url'] ?? '#'); ?>"><?php echo e($footer['cta_label'] ?? 'Teklif Al'); ?></a>
      </div>
    </div>

    <div class="duyona-footer__bottom">
      <p class="duyona-footer__bottom-text"><?php echo e($footer['copyright'] ?? '© 2026 Duyona. Tüm hakları saklıdır.'); ?></p>
      <div class="duyona-footer__bottom-right">
        <?php if(!empty($social['instagram']) || !empty($footer['instagram']) || !empty($socialFallback['instagram'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['instagram'] ?? $footer['instagram'] ?? $socialFallback['instagram'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-instagram"></i></a>
        <?php endif; ?>
        <?php if(!empty($social['twitter']) || !empty($footer['twitter']) || !empty($socialFallback['twitter'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['twitter'] ?? $footer['twitter'] ?? $socialFallback['twitter'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-x-twitter"></i></a>
        <?php endif; ?>
        <?php if(!empty($social['facebook']) || !empty($footer['facebook']) || !empty($socialFallback['facebook'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['facebook'] ?? $footer['facebook'] ?? $socialFallback['facebook'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-facebook-f"></i></a>
        <?php endif; ?>
        <?php if(!empty($social['linkedin']) || !empty($footer['linkedin']) || !empty($socialFallback['linkedin'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['linkedin'] ?? $footer['linkedin'] ?? $socialFallback['linkedin'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-linkedin-in"></i></a>
        <?php endif; ?>
        <?php if(!empty($social['youtube']) || !empty($footer['youtube']) || !empty($socialFallback['youtube'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['youtube'] ?? $footer['youtube'] ?? $socialFallback['youtube'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-youtube"></i></a>
        <?php endif; ?>
        <?php if(!empty($social['tiktok']) || !empty($footer['tiktok']) || !empty($socialFallback['tiktok'])): ?>
          <a class="duyona-footer__social-btn" href="<?php echo e($toHref($social['tiktok'] ?? $footer['tiktok'] ?? $socialFallback['tiktok'])); ?>" target="_blank" rel="noopener"><i class="fa-brands fa-tiktok"></i></a>
        <?php endif; ?>
        <a class="duyona-footer__bottom-link" href="<?php echo e($footer['bottom_link_url'] ?? '#'); ?>"><?php echo e($footer['bottom_link_label'] ?? 'Gizlilik Sözleşmesi'); ?></a>
      </div>
    </div>
  </div>

  <?php if(!empty($footer['wa_url'])): ?>
    <a class="duyona-footer__wa" href="<?php echo e($footer['wa_url']); ?>" target="_blank" rel="noopener">
      <i class="fa-brands fa-whatsapp"></i>
    </a>
  <?php endif; ?>
</footer>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/site/partials/footer.blade.php ENDPATH**/ ?>