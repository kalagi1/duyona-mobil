@php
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
@endphp

<footer class="duyona-footer">
  <div class="container">
    <div class="row gy-4">
      <div class="col-xl-3 col-lg-6">
        @if (!empty($footer['logo']) || !empty($header['logo']))
          <img class="duyona-footer__logo" src="{{ $footer['logo'] ?? $header['logo'] }}" alt="Duyona">
        @endif
        <p class="duyona-footer__about">{{ $footer['about'] ?? 'Duyona ile güvenli dijital destek yolculuğunu başlatın.' }}</p>
      </div>

      <div class="col-xl-2 col-lg-3 col-md-6">
        <h4 class="duyona-footer__title">{{ $footer['quick_title'] ?? 'Hızlı Bağlantılar' }}</h4>
        <ul class="duyona-footer__links">
          @foreach ($quickLinks as $item)
            <li><a href="{{ $item['url'] ?? '#' }}">{{ $item['label'] ?? '' }}</a></li>
          @endforeach
        </ul>
      </div>

      <div class="col-xl-2 col-lg-3 col-md-6">
        <h4 class="duyona-footer__title">{{ $footer['legal_title'] ?? 'Yasal' }}</h4>
        <ul class="duyona-footer__links">
          @foreach ($legalLinks as $item)
            <li><a href="{{ $item['url'] ?? '#' }}">{{ $item['label'] ?? '' }}</a></li>
          @endforeach
        </ul>
      </div>

      <div class="col-xl-3 col-lg-6">
        <h4 class="duyona-footer__title">{{ $footer['contact_title'] ?? 'İletişim' }}</h4>
        <ul class="duyona-footer__contact-list">
          <li class="duyona-footer__contact-item">
            <i class="fa-regular fa-envelope"></i>
            <a href="mailto:{{ $footer['email'] ?? '' }}">{{ $footer['email'] ?? '' }}</a>
          </li>
          <li class="duyona-footer__contact-item">
            <i class="fa-solid fa-phone"></i>
            <a href="tel:{{ preg_replace('/\s+/', '', $footer['phone'] ?? '') }}">{{ $footer['phone'] ?? '' }}</a>
          </li>
          <li class="duyona-footer__contact-item">
            <i class="fa-solid fa-location-dot"></i>
            <span>{{ $footer['address'] ?? '' }}</span>
          </li>
        </ul>
      </div>

      <div class="col-xl-2 col-lg-6">
        <h4 class="duyona-footer__title">{{ $footer['cta_title'] ?? 'Bize Ulaşın' }}</h4>
        <a class="duyona-footer__cta-btn" href="{{ $footer['cta_url'] ?? '#' }}">{{ $footer['cta_label'] ?? 'Teklif Al' }}</a>
      </div>
    </div>

    <div class="duyona-footer__bottom">
      <p class="duyona-footer__bottom-text">{{ $footer['copyright'] ?? '© 2026 Duyona. Tüm hakları saklıdır.' }}</p>
      <div class="duyona-footer__bottom-right">
        @if (!empty($social['instagram']) || !empty($footer['instagram']) || !empty($socialFallback['instagram']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['instagram'] ?? $footer['instagram'] ?? $socialFallback['instagram']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-instagram"></i></a>
        @endif
        @if (!empty($social['twitter']) || !empty($footer['twitter']) || !empty($socialFallback['twitter']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['twitter'] ?? $footer['twitter'] ?? $socialFallback['twitter']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-x-twitter"></i></a>
        @endif
        @if (!empty($social['facebook']) || !empty($footer['facebook']) || !empty($socialFallback['facebook']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['facebook'] ?? $footer['facebook'] ?? $socialFallback['facebook']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-facebook-f"></i></a>
        @endif
        @if (!empty($social['linkedin']) || !empty($footer['linkedin']) || !empty($socialFallback['linkedin']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['linkedin'] ?? $footer['linkedin'] ?? $socialFallback['linkedin']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-linkedin-in"></i></a>
        @endif
        @if (!empty($social['youtube']) || !empty($footer['youtube']) || !empty($socialFallback['youtube']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['youtube'] ?? $footer['youtube'] ?? $socialFallback['youtube']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-youtube"></i></a>
        @endif
        @if (!empty($social['tiktok']) || !empty($footer['tiktok']) || !empty($socialFallback['tiktok']))
          <a class="duyona-footer__social-btn" href="{{ $toHref($social['tiktok'] ?? $footer['tiktok'] ?? $socialFallback['tiktok']) }}" target="_blank" rel="noopener"><i class="fa-brands fa-tiktok"></i></a>
        @endif
        <a class="duyona-footer__bottom-link" href="{{ $footer['bottom_link_url'] ?? '#' }}">{{ $footer['bottom_link_label'] ?? 'Gizlilik Sözleşmesi' }}</a>
      </div>
    </div>
  </div>

  @if (!empty($footer['wa_url']))
    <a class="duyona-footer__wa" href="{{ $footer['wa_url'] }}" target="_blank" rel="noopener">
      <i class="fa-brands fa-whatsapp"></i>
    </a>
  @endif
</footer>
