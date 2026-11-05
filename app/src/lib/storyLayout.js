// One composition space for the camera, editor, export and story viewer.
export const STORY_ASPECT_RATIO = 9 / 16;
export const STORY_EXPORT_SIZE = { width: 1080, height: 1920 };

export function storyFrameLayout(width, height, insets = {}) {
  const top = Math.max(Number(insets.top) || 0, 0) + 8;
  const bottom = Math.max(Number(insets.bottom) || 0, 8) + 96;
  const availableHeight = Math.max(1, height - top - bottom);
  const frameWidth = Math.max(1, Math.min(width, availableHeight * STORY_ASPECT_RATIO));
  const frameHeight = frameWidth / STORY_ASPECT_RATIO;
  return { width: frameWidth, height: frameHeight, left: (width - frameWidth) / 2, top: top + (availableHeight - frameHeight) / 2 };
}

// Camera-only chrome: keep export composition unchanged and reserve controls once.
export function storyCameraLayout(width, height, insets = {}) {
  const topInset = Math.max(0, Number(insets.top) || 0);
  const bottomInset = Math.max(8, Number(insets.bottom) || 0);
  const leftInset = Math.max(0, Number(insets.left) || 0);
  const rightInset = Math.max(0, Number(insets.right) || 0);
  const controlsHeight = 72;
  const availableWidth = Math.max(1, width - leftInset - rightInset);
  const availableHeight = Math.max(1, height - topInset - bottomInset - controlsHeight);
  const frameWidth = Math.min(availableWidth, availableHeight * STORY_ASPECT_RATIO);
  const frameHeight = frameWidth / STORY_ASPECT_RATIO;
  const top = Math.max(topInset, height - bottomInset - controlsHeight - frameHeight);
  return {
    frame: { width: frameWidth, height: frameHeight, left: leftInset + (availableWidth - frameWidth) / 2, top },
    controls: { top: top + frameHeight, left: leftInset, width: availableWidth, height: controlsHeight },
  };
}

// The viewport determines presentation scale; safe areas and controls never
// participate in the media coordinate system. Legacy non-Story canvases can
// still supply their explicit reference size without rewriting their exports.
export function storySceneLayout({ width, height, canvas = STORY_EXPORT_SIZE }) {
  const viewportWidth = Math.max(1, Number(width) || 1);
  const viewportHeight = Math.max(1, Number(height) || 1);
  const referenceWidth = Math.max(1, Number(canvas.width) || STORY_EXPORT_SIZE.width);
  const referenceHeight = Math.max(1, Number(canvas.height) || STORY_EXPORT_SIZE.height);
  const ratio = Math.min(viewportWidth / referenceWidth, viewportHeight / referenceHeight);
  const sceneWidth = referenceWidth * ratio, sceneHeight = referenceHeight * ratio;
  return {
    canvas: { width: referenceWidth, height: referenceHeight },
    scene: { left: (viewportWidth - sceneWidth) / 2, top: (viewportHeight - sceneHeight) / 2, width: sceneWidth, height: sceneHeight },
    ratio,
    center: { x: viewportWidth / 2, y: viewportHeight / 2 },
  };
}
