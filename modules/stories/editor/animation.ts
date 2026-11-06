export const EFFECTS = ['none', 'fade', 'slide'] as const;
export type Effect = typeof EFFECTS[number];
export type LayerAnimation = Readonly<{ enter: Effect; exit: Effect; startMs: number; endMs?: number }>;

export const DEFAULT_ANIMATION: LayerAnimation = { enter: 'none', exit: 'none', startMs: 0 };

export function animationFrame(animation: LayerAnimation, time: number, duration: number) {
  const end = Math.min(animation.endMs ?? duration, duration);
  const length = Math.min(350, (end - animation.startMs) / 2);
  if (length <= 0 || time < animation.startMs || time >= end) return { opacity: 0, offsetY: 0 };
  const enter = 1 - Math.min(1, (time - animation.startMs) / length);
  const exit = 1 - Math.min(1, (end - time) / length);
  return {
    opacity: 1 - Math.max(animation.enter === 'fade' ? enter : 0, animation.exit === 'fade' ? exit : 0),
    offsetY: .04 * ((animation.enter === 'slide' ? enter : 0) - (animation.exit === 'slide' ? exit : 0)),
  };
}

export function validAnimation(value: unknown): value is LayerAnimation {
  if (!value || typeof value !== 'object') return false;
  const animation = value as LayerAnimation;
  return EFFECTS.includes(animation.enter) && EFFECTS.includes(animation.exit) &&
    Number.isFinite(animation.startMs) && animation.startMs >= 0 && animation.startMs < 60000 &&
    (animation.endMs === undefined || Number.isFinite(animation.endMs) && animation.endMs > animation.startMs && animation.endMs <= 60000);
}
