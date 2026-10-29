<style>
  .duyona-footer {
    background: linear-gradient(180deg, #081212 0%, #050b0c 100%);
    color: #d1d5db;
    padding: 56px 0 18px;
    position: relative;
    overflow: hidden;
  }
  .duyona-footer__logo {
    max-width: 180px;
    width: 100%;
    height: auto;
    margin-bottom: 18px;
  }
  .duyona-footer__about {
    color: <?php echo e($footer['about_color'] ?? '#9aa4af'); ?>;
    line-height: 1.75;
    font-size: 18px;
    max-width: 300px;
  }
  .duyona-footer__title {
    color: <?php echo e($footer['title_color'] ?? '#ffffff'); ?>;
    font-size: 30px;
    font-weight: 700;
    margin-bottom: 18px;
  }
  .duyona-footer__links,
  .duyona-footer__contact-list {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .duyona-footer__links li,
  .duyona-footer__contact-list li {
    margin-bottom: 14px;
  }
  .duyona-footer__links a {
    color: <?php echo e($footer['link_color'] ?? '#b9c2ca'); ?>;
    font-size: 29px;
    font-weight: 500;
    text-decoration: none;
  }
  .duyona-footer__links a:hover {
    color: <?php echo e($footer['link_hover_color'] ?? '#ffffff'); ?>;
  }
  .duyona-footer__contact-item {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    color: <?php echo e($footer['contact_color'] ?? '#b9c2ca'); ?>;
    font-size: 24px;
    line-height: 1.5;
  }
  .duyona-footer__contact-item i {
    color: <?php echo e($footer['icon_color'] ?? '#10b981'); ?>;
    margin-top: 3px;
  }
  .duyona-footer__contact-item a {
    color: inherit;
    text-decoration: none;
  }
  .duyona-footer__cta-btn {
    width: 100%;
    border: 0;
    border-radius: 12px;
    padding: 14px 18px;
    background: <?php echo e($footer['cta_bg'] ?? '#0f6a4f'); ?>;
    color: <?php echo e($footer['cta_color'] ?? '#ffffff'); ?>;
    font-weight: 700;
    font-size: 20px;
    text-align: center;
    text-decoration: none;
    display: inline-block;
    transition: opacity .2s ease;
  }
  .duyona-footer__cta-btn:hover {
    opacity: .9;
    color: <?php echo e($footer['cta_color'] ?? '#ffffff'); ?>;
  }
  .duyona-footer__bottom {
    border-top: 1px solid rgba(255,255,255,0.1);
    margin-top: 34px;
    padding-top: 16px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
  }
  .duyona-footer__bottom-text {
    color: <?php echo e($footer['copyright_color'] ?? '#8a949f'); ?>;
    font-size: 20px;
    margin: 0;
  }
  .duyona-footer__bottom-link {
    color: <?php echo e($footer['bottom_link_color'] ?? '#9fb0c0'); ?>;
    text-decoration: none;
    font-size: 20px;
  }
  .duyona-footer__bottom-right {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .duyona-footer__social-btn {
    width: 36px;
    height: 36px;
    border-radius: 999px;
    border: 1px solid rgba(255,255,255,0.15);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: <?php echo e($footer['bottom_link_color'] ?? '#9fb0c0'); ?>;
    text-decoration: none;
    transition: all .2s ease;
  }
  .duyona-footer__social-btn:hover {
    color: #fff;
    border-color: rgba(255,255,255,0.35);
    background: rgba(255,255,255,0.06);
  }
  .duyona-footer__bottom-link:hover {
    color: #fff;
  }
  .duyona-footer__wa {
    position: fixed;
    right: 24px;
    bottom: 24px;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    border: 0;
    background: <?php echo e($footer['wa_bg'] ?? '#22c55e'); ?>;
    color: #fff;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 8px 24px rgba(16,185,129,.35);
    z-index: 50;
    text-decoration: none;
    font-size: 28px;
  }
  @media (max-width: 991px) {
    .duyona-footer { padding-top: 40px; }
    .duyona-footer__title { font-size: 22px; margin-top: 14px; }
    .duyona-footer__links a { font-size: 18px; }
    .duyona-footer__contact-item { font-size: 16px; }
    .duyona-footer__bottom-text,
    .duyona-footer__bottom-link { font-size: 14px; }
    .duyona-footer__bottom-right { justify-content: flex-start; }
  }
</style>
<?php /**PATH /Users/abdurrahmanislamoglu/Downloads/duyona-mobil/artifacts/backend-merged-2026-10-19/duyona-panel/resources/views/site/partials/footer-styles.blade.php ENDPATH**/ ?>