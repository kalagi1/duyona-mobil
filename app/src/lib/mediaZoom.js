export const MAX_MEDIA_ZOOM = 6;
export function clampZoom(value, min, max) {
  'worklet';
  return Math.min(max, Math.max(min, value));
}

// Bound panning to the actual contained image/video, including letterboxing.
export function zoomOffset(value, scale, viewport, content) {
  'worklet';
  const limit = Math.max(0, (content * scale - viewport) / 2);
  return clampZoom(value, -limit, limit);
}

export function containedMediaSize(width, height, mediaWidth, mediaHeight) {
  if (!(mediaWidth > 0 && mediaHeight > 0)) return { width, height };
  const fit = Math.min(width / mediaWidth, height / mediaHeight);
  return { width: mediaWidth * fit, height: mediaHeight * fit };
}
