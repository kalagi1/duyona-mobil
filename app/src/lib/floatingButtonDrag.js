const BUTTON_SIZE = 58;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function floatingButtonBounds({ width, height, bottom, top = 0, left = 0, right = 0 }) {
  const minX = left + 8;
  const maxX = Math.max(minX, width - right - BUTTON_SIZE - 8);
  const minY = top + 8;
  const maxY = Math.max(minY, height - bottom - BUTTON_SIZE);
  return { minX, maxX, minY, maxY, originX: width - 16 - BUTTON_SIZE, originY: height - bottom - BUTTON_SIZE };
}

export function clampButtonOffset(offset, bounds) {
  return {
    x: clamp(bounds.originX + offset.x, bounds.minX, bounds.maxX) - bounds.originX,
    y: clamp(bounds.originY + offset.y, bounds.minY, bounds.maxY) - bounds.originY,
  };
}

// Normalized coordinates preserve the chosen location across different screen sizes.
export function restoreButtonOffset(placement, bounds) {
  if (!placement) return clampButtonOffset({ x: 0, y: 0 }, bounds);
  return clampButtonOffset({
    x: bounds.minX + placement.x * (bounds.maxX - bounds.minX) - bounds.originX,
    y: bounds.minY + placement.y * (bounds.maxY - bounds.minY) - bounds.originY,
  }, bounds);
}

export function rememberButtonOffset(offset, bounds) {
  const point = clampButtonOffset(offset, bounds);
  return {
    x: (bounds.originX + point.x - bounds.minX) / Math.max(1, bounds.maxX - bounds.minX),
    y: (bounds.originY + point.y - bounds.minY) / Math.max(1, bounds.maxY - bounds.minY),
  };
}
