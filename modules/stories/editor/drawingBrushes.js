export const DRAWING_TOOLS = [{ key: 'pen', label: 'Kalem', icon: 'pencil-outline' }, { key: 'marker', label: 'Marker', icon: 'brush-outline' }, { key: 'neon', label: 'Neon', icon: 'flash-outline' }, { key: 'eraser', label: 'Silgi', icon: 'remove-circle-outline' }];
export const DEFAULT_DRAWING_TOOL = Object.freeze({ kind: 'pen', color: '#FFFFFF', width: 12 });
export function normalizeDrawingTool(value = {}) {
  const width = Number(value.width);
  return { kind: DRAWING_TOOLS.some(tool => tool.key === value.kind) ? value.kind : 'pen', color: /^#[\da-f]{6}([\da-f]{2})?$/i.test(value.color || '') ? value.color : '#FFFFFF', width: Number.isFinite(width) ? Math.max(2, Math.min(80, width)) : 12 };
}
// Erasers are stored in each stroke's local coordinates, so later transforms,
// undo and export move the holes with the original stroke, not with the screen.
export function drawingEraseMask(layer, path, radius) {
  const scale = layer.scale || 1, angle = -(layer.rotation || 0), cos = Math.cos(angle), sin = Math.sin(angle);
  return { radius: radius / scale, points: path.map(([x, y]) => {
    const dx = x - (layer.x || 0) - 540, dy = y - (layer.y || 0) - 960;
    return [540 + (dx * cos - dy * sin) / scale, 960 + (dx * sin + dy * cos) / scale];
  }) };
}
function bounds(points, margin = 0) {
  return points.reduce((b, [x, y]) => [Math.min(b[0], x - margin), Math.min(b[1], y - margin), Math.max(b[2], x + margin), Math.max(b[3], y + margin)], [Infinity, Infinity, -Infinity, -Infinity]);
}
export function eraseDrawingPrecisely(layers, path, radius) {
  if (!Array.isArray(path) || !path.length || path.some(point => !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) || !Number.isFinite(radius) || radius <= 0) return layers;
  let changed = false;
  const result = layers.map(layer => {
    if (layer.type !== 'drawing' || layer.visible === false || !layer.points?.length) return layer;
    const mask = drawingEraseMask(layer, path, radius);
    const brushWidth = (layer.strokeWidth || layer.width || 10) * (layer.brushKind === 'neon' ? 2.8 : 1);
    const a = bounds(layer.points, brushWidth / 2), b = bounds(mask.points, mask.radius);
    if (a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1]) return layer;
    changed = true;
    return { ...layer, erasures: [...(layer.erasures || []), mask] };
  });
  return changed ? result : layers;
}
