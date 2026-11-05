// A bounded, origin-aware native-driver transition, not a shared-element screen.
export function galleryCellOrigin(event, size) {
  const touch = event?.nativeEvent;
  if (![touch?.pageX, touch?.pageY, touch?.locationX, touch?.locationY].every(Number.isFinite)) return null;
  return { x: touch.pageX - touch.locationX, y: touch.pageY - touch.locationY, width: size, height: size * 5 / 4 };
}

export function previewTransform(origin, target) {
  if (!origin || !target?.width || !target?.height) return { scale: 0.88, x: 0, y: 18 };
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
  return {
    scale: Math.max(0.4, Math.min(0.88, origin.width / target.width)),
    x: clamp(origin.x + origin.width / 2 - target.x - target.width / 2, target.width * 0.3),
    y: clamp(origin.y + origin.height / 2 - target.y - target.height / 2, target.height * 0.25),
  };
}
