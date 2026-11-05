export const EDITOR_HISTORY_LIMIT = 40;
export const EDITOR_LAYER_LIMIT = 100;
export const MAX_STROKE_POINTS = 1200;
export const MAX_DRAWING_POINTS = 18000;
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
export const bound = (value, min, max) => Math.min(max, Math.max(min, value));
export const normalizeAngle = angle => Math.atan2(Math.sin(finite(angle, 0)), Math.cos(finite(angle, 0)));
export const sameValues = (a, b) => a === b || (!!a && !!b && Object.keys(b).every(key => a[key] === b[key] || (a[key] && b[key] && typeof b[key] === 'object' && !Array.isArray(b[key]) && Object.keys(b[key]).every(k => a[key][k] === b[key][k]))) && Object.keys(a).length === Object.keys(b).length);
export function normalizeLayer(layer, index = 0) {
  const drawing = layer.type === 'drawing';
  return { ...layer, id: layer.id || `legacy-layer-${index}`, x: finite(layer.x, 0), y: finite(layer.y, 0),
    width: drawing ? finite(layer.strokeWidth ?? layer.width, 10) : bound(finite(layer.width, layer.type === 'sticker' ? 360 : 760), 48, 1080),
    height: bound(finite(layer.height, drawing ? 1920 : 200), 32, 1920),
    size: drawing ? { width: 1080, height: 1920 } : undefined,
    scale: bound(finite(layer.scale, 1), .15, 8), rotation: normalizeAngle(layer.rotation),
    zIndex: finite(layer.zIndex, index + 1), visible: layer.visible !== false,
    ...(drawing ? { strokeWidth: bound(finite(layer.strokeWidth ?? layer.width, 10), 1, 100), points: (layer.points || []).slice(0, MAX_STROKE_POINTS) } : {}),
  };
}
export function normalizeEditorDocument(document) {
  if (document.editorRevision === 3) return document;
  return { ...document, editorRevision: 3, backgroundBlur: document.backgroundBlur || false,
    media: document.media ? { ...document.media, id: `${document.id}-media`, kind: 'media', zIndex: document.media.zIndex || 0, visible: document.media.visible !== false,
      fit: document.media.fit || 'cover', crop: document.media.crop || { x: 0, y: 0, width: 1, height: 1 }, coverTimeMs: document.media.coverTimeMs || 0 } : null,
    layers: document.layers.map(normalizeLayer),
  };
}
export function sceneLayers(document) {
  const media = document.media;
  return [ ...(media ? [{ ...media, type: 'media', mediaType: media.type, x: media.transform.x, y: media.transform.y, width: document.canvas.width, height: document.canvas.height, scale: media.transform.scale, rotation: media.transform.rotation }] : []), ...document.layers ].filter(l => l.visible !== false).sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
}
export function cropToAspect(width, height, aspect = 9 / 16) {
  if (!(width > 0 && height > 0)) return { x: 0, y: 0, width: 1, height: 1 };
  const source = width / height;
  return source > aspect ? { x: (1 - aspect / source) / 2, y: 0, width: aspect / source, height: 1 } : { x: 0, y: (1 - source / aspect) / 2, width: 1, height: source / aspect };
}
export function normalizeCrop(crop) {
  const width = bound(finite(crop?.width, 1), .05, 1), height = bound(finite(crop?.height, 1), .05, 1);
  return { x: bound(finite(crop?.x, 0), 0, 1 - width), y: bound(finite(crop?.y, 0), 0, 1 - height), width, height };
}
export function mediaGeometry(media, width, height) {
  const crop = normalizeCrop(media.crop), originalWidth = media.width || 1080, originalHeight = media.height || 1920;
  const croppedWidth = originalWidth * crop.width, croppedHeight = originalHeight * crop.height;
  const scale = (media.fit === 'contain' ? Math.min : Math.max)(width / croppedWidth, height / croppedHeight);
  return { width: originalWidth * scale, height: originalHeight * scale, left: (width - croppedWidth * scale) / 2 - crop.x * originalWidth * scale, top: (height - croppedHeight * scale) / 2 - crop.y * originalHeight * scale };
}
export function trimRange(media, start, end) {
  const duration = Math.max(0, finite(media.durationMs, 0)), minimum = Math.min(100, duration);
  const to = bound(finite(end, duration), minimum, duration), from = bound(finite(start, 0), 0, Math.max(0, to - minimum));
  return { trimStartMs: from, trimEndMs: to, coverTimeMs: bound(media.coverTimeMs || from, from, to) };
}
export function reorderScene(document, id, offset) {
  const all = [document.media, ...document.layers].filter(Boolean).sort((a,b) => (a.zIndex || 0) - (b.zIndex || 0));
  const from = all.findIndex(l => l.id === id), to = bound(from + offset, 0, all.length - 1);
  if (from < 0 || from === to) return document;
  const [layer] = all.splice(from, 1); all.splice(to, 0, layer);
  const order = new Map(all.map((item,index) => [item.id,index]));
  return { ...document, media: { ...document.media, zIndex: order.get(document.media.id) }, layers: document.layers.map(item => ({ ...item, zIndex: order.get(item.id) })) };
}
export function drawingPointCount(layers) { return layers.reduce((n,l) => n + (l.type === 'drawing' ? l.points.length + (l.erasures || []).reduce((count, mask) => count + mask.points.length, 0) : 0), 0); }

// Text that fits stays inside the canvas. Oversized text retains a visible
// portion so it can always be selected again. Other layer gestures are unchanged.
export function constrainTextTransform(layer, transform) {
  'worklet';
  const w = layer.width || 760, h = layer.height || 200;
  const scale = Math.max(.15,Math.min(8,transform.scale ?? layer.scale ?? 1));
  const rotation = transform.rotation ?? layer.rotation ?? 0;
  const cos = Math.abs(Math.cos(rotation)), sin = Math.abs(Math.sin(rotation));
  const boxW = (w*cos+h*sin)*scale, boxH = (w*sin+h*cos)*scale;
  const minX = boxW <= 1080 ? (boxW-w)/2 : 40-(w+boxW)/2;
  const maxX = boxW <= 1080 ? 1080-(boxW+w)/2 : 1040+(boxW-w)/2;
  const minY = boxH <= 1920 ? (boxH-h)/2 : 40-(h+boxH)/2;
  const maxY = boxH <= 1920 ? 1920-(boxH+h)/2 : 1880+(boxH-h)/2;
  return {x:Math.max(minX,Math.min(maxX,transform.x ?? layer.x ?? 0)),y:Math.max(minY,Math.min(maxY,transform.y ?? layer.y ?? 0)),scale,rotation};
}
