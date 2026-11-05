import type { Transform } from './model';
export type CenterGuides = Readonly<{ x: boolean; y: boolean }>;
export const NO_GUIDES: CenterGuides = { x: false, y: false };
// Point thresholds stay consistent across canvas sizes. A wider release band
// prevents guide flicker while the finger is held near the center.
export function snapObject(value: Transform, previous: CenterGuides, width: number, height: number) {
  const x = Math.abs(value.x-.5)*width <= (previous.x ? 12 : 6);
  const y = Math.abs(value.y-.5)*height <= (previous.y ? 12 : 6);
  return { value: { ...value, x: x ? .5 : value.x, y: y ? .5 : value.y }, guides: { x, y } };
}
export function overTrash(x: number, y: number, left: number, top: number, width: number, height: number) {
  return Math.hypot(x-(left+width/2),y-(top+height-41)) <= 42;
}
export function doubleTap(previous: { time: number; x: number; y: number } | null, current: { time: number; x: number; y: number }) {
  return !!previous && current.time-previous.time>=0 && current.time-previous.time<=280 && Math.hypot(current.x-previous.x,current.y-previous.y)<=24;
}
