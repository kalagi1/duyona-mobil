// Shared geometry keeps the create button above the actual floating tab bar.
export function floatingNavigationLayout({ width, bottomInset = 0, platform, hasBottomBar = false, bottomGap = 8 }) {
  const scale = size => Math.round(size * Math.min(width / 375, 1.05));
  const barBottom = Math.max(bottomInset, scale(platform === 'ios' ? 16 : 10)) + scale(bottomGap);
  const barHeight = Math.max(44, scale(40)) + scale(8) * 2;
  const buttonBottom = hasBottomBar ? barBottom + barHeight + 12 : Math.max(bottomInset, 16);
  const buttonSize = 56, heartSize = 40, buttonRight = 16;
  return {
    buttonSize, heartSize, buttonRight,
    heartRight: buttonRight + (buttonSize - heartSize) / 2,
    heartBottom: buttonBottom + buttonSize + 12,
    barBottom,
    buttonBottom,
  };
}
