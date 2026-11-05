import type { Transform } from './model';
export const normalizeAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
export function constrainMedia(value: Transform): Transform {
  return { x: Math.max(0, Math.min(1, value.x)), y: Math.max(0, Math.min(1, value.y)), scale: Math.max(.25, Math.min(6, value.scale)), rotation: normalizeAngle(value.rotation) };
}
export function mediaRect(asset: { width: number; height: number }, width: number, height: number, value: Transform) {
  const cover = Math.max(width / asset.width, height / asset.height) * value.scale;
  const w = asset.width * cover, h = asset.height * cover;
  return { width: w, height: h, left: value.x * width - w / 2, top: value.y * height - h / 2 };
}
export function transformGesture(start: Transform, width: number, height: number, deltaX: number, deltaY: number, ratio: number, angle: number, anchorX: number, anchorY: number, minScale = .25, maxScale = 6): Transform {
  const scale = Math.max(minScale, Math.min(maxScale, start.scale * ratio));
  const applied = scale / start.scale;
  const x = (start.x * width - anchorX) * applied, y = (start.y * height - anchorY) * applied;
  const c = Math.cos(angle), s = Math.sin(angle);
  return { x: (anchorX + deltaX + c * x - s * y) / width, y: (anchorY + deltaY + s * x + c * y) / height, scale, rotation: normalizeAngle(start.rotation + angle) };
}
