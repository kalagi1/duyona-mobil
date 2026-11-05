export const pinchZoom = (initial: number, startDistance: number, distance: number) =>
  Math.max(0, Math.min(1, initial + (distance - startDistance) / 700));
