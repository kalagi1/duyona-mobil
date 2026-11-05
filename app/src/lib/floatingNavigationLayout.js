// Shared geometry keeps the create button above the actual floating tab bar.
export function floatingNavigationLayout({ width, bottomInset = 0, platform, hasBottomBar = false, bottomGap = 8 }) {
  const scale = size => Math.round(size * Math.min(width / 375, 1.05));
  const barBottom = platform === 'ios'
    ? scale(16) + scale(bottomGap)
    : Math.max(bottomInset, scale(10)) + scale(bottomGap);
  const barHeight = scale(40) + scale(8) * 2;
  return {
    barBottom,
    buttonBottom: hasBottomBar ? barBottom + barHeight + 12 : Math.max(bottomInset, 16),
  };
}
