import { COLORS } from './colors.js';

// Shared by every post surface; authored text layouts remain independent.
export const FEED = Object.freeze({
  maxWidth: 660,
  space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
  avatar: 42,
  avatarGap: 10,
  touch: 44,
  radius: { small: 8, media: 14 },
  text: { body: 15, line: 22, thoughtLine: 21, name: 15, meta: 12, count: 12 },
  colors: { ...COLORS, secondary: COLORS.textSoft, hover: COLORS.surface, liked: '#C9362B' },
});

export function feedGeometry(width) {
  const row = Math.min(FEED.maxWidth, Math.max(0, width));
  const inset = row < 360 ? FEED.space.md : FEED.space.lg;
  const content = Math.max(0, row - inset * 2 - FEED.avatar - FEED.avatarGap);
  return { row, inset, content, thumbnail: Math.max(0, (content - FEED.space.xs * 2) / 3) };
}

export function imageAspect(media, measuredHeightOverWidth) {
  const w = Number(media?.width);
  const h = Number(media?.height);
  const ratio = w > 0 && h > 0 ? w / h : measuredHeightOverWidth > 0 ? 1 / measuredHeightOverWidth : 1;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}
