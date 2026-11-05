import { storySceneLayout, STORY_ASPECT_RATIO } from '../../../app/src/lib/storyLayout.js';
export const CAMERA_TOUCH_SIZE = 44;
export const CAMERA_MODE_WIDTH = 80;
export const STORY_CAMERA_ASPECT = STORY_ASPECT_RATIO;

// The entire shared Story scene stays visible; controls overlay that scene.
// Sensor media is center-covered inside it, just like Review, Editor and export.
export function storyCameraUiLayout(width, height, insets = {}) {
  const viewportWidth = Math.max(1, width), viewportHeight = Math.max(1, height);
  const top = Math.max(0, insets.top || 0), bottom = Math.max(0, insets.bottom || 0);
  const { scene } = storySceneLayout({ width: viewportWidth, height: viewportHeight });
  const usableHeight = Math.max(1, viewportHeight - top - bottom);
  return {
    preview: { position: 'absolute', ...scene },
    sideInset: Math.max(14, insets.left || 0, insets.right || 0),
    headerTop: top + 8,
    bottomSpace: Math.max(bottom, 16),
    shutterSize: Math.max(68, Math.min(84, viewportWidth * 0.22, usableHeight * 0.17)),
    compact: usableHeight < 600,
  };
}
export function pinchZoom(start, scale) {
  const base = Math.min(1, Math.max(0, start));
  if (!Number.isFinite(scale) || scale <= 0) return base;
  return Math.min(1, Math.max(0, base + Math.log2(scale) * 0.24));
}
export function modeAfterSwipe(current, translationX = 0, velocityX = 0) {
  if (Math.abs(translationX) < 28 && Math.abs(velocityX) < 450) return current;
  const direction = Math.abs(translationX) >= 8 ? translationX : velocityX;
  return direction < 0 ? 'video' : 'picture';
}
