import { MAX_COLLAGE_PHOTOS, STORY_CANVAS } from '../config';
import type { Collage } from '../collage/model';
import type { Layer, Transform } from '../editor/model';
import { validateMedia, type MediaAsset } from './media';

export type Background = Readonly<{ kind: 'single'; asset: MediaAsset; transform: Transform; muted: boolean }> | Collage;
export type Composition = Readonly<{
  schemaVersion: 1;
  id: string;
  revision: number;
  canvas: typeof STORY_CANVAS;
  background: Background;
  layers: readonly Layer[];
}>;
export const centeredTransform = (): Transform => ({ x: 0.5, y: 0.5, scale: 1, rotation: 0 });
function validateTransform(value: Transform): void {
  if (![value.x, value.y, value.scale, value.rotation].every(Number.isFinite) || value.scale <= 0) {
    throw new Error('Invalid transform.');
  }
}
export function validateComposition(value: Composition): void {
  if (value.schemaVersion !== 1 || !value.id.trim() || !Number.isSafeInteger(value.revision) || value.revision < 0) {
    throw new Error('Invalid composition identity/version.');
  }
  if (value.canvas.width !== STORY_CANVAS.width || value.canvas.height !== STORY_CANVAS.height) {
    throw new Error('Composition must use the 9:16 canvas.');
  }
  const background = value.background;
  if (background.kind === 'single') {
    validateMedia(background.asset);
    validateTransform(background.transform);
  } else if (background.kind === 'collage') {
    if (!background.templateId.trim() || background.cells.length < 2 || background.cells.length > MAX_COLLAGE_PHOTOS) {
      throw new Error('Collages require a template and 2–6 photos.');
    }
    const ids = new Set<string>();
    for (const cell of background.cells) {
      if (!cell.id.trim() || ids.has(cell.id) || cell.photo.kind !== 'photo') throw new Error('Invalid collage cell.');
      ids.add(cell.id);
      validateMedia(cell.photo);
      validateTransform(cell.transform);
      const { x, y, width, height } = cell.frame;
      if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1 || y + height > 1) {
        throw new Error('Collage cell must fit inside the canvas.');
      }
    }
  } else {
    throw new Error('Unsupported background.');
  }
  const ids = new Set<string>();
  for (const layer of value.layers) {
    if (!layer.id.trim() || ids.has(layer.id)) throw new Error('Layer IDs must be unique.');
    ids.add(layer.id);
    if (layer.kind === 'stroke') {
      if (!['brush', 'eraser'].includes(layer.tool) || !/^#[0-9a-f]{3,8}$/i.test(layer.color) || !Number.isFinite(layer.width) || layer.width <= 0 || layer.width > 1 || !layer.points.length || layer.points.length > 4096 ||
        layer.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid stroke.');
    } else if (layer.kind === 'text' || layer.kind === 'sticker') {
      validateTransform(layer.transform);
      if (!Number.isFinite(layer.width) || layer.width <= 0) throw new Error('Invalid layer width.');
      if (layer.kind === 'sticker' && (!Number.isFinite(layer.height) || layer.height <= 0)) throw new Error('Invalid sticker height.');
      if (layer.kind === 'text') {
        if (!Number.isFinite(layer.fontSize) || layer.fontSize <= 0 || layer.fontSize > 1) throw new Error('Invalid font size.');
        if (!layer.text.trim() || layer.text.length > 800 || !['system', 'classic', 'modern', 'serif', 'typewriter', 'handwritten'].includes(layer.fontId) || !['left', 'center', 'right'].includes(layer.alignment) || !/^#[0-9a-f]{3,8}$/i.test(layer.color) || layer.background !== null && !/^#[0-9a-f]{3,8}$/i.test(layer.background)) throw new Error('Invalid text.');
      }
      if (layer.kind === 'sticker') {
        if (layer.appearance !== undefined && !['paper','clear','brand','dark'].includes(layer.appearance)) throw new Error('Invalid sticker appearance.');
        const c = layer.content;
        if (c.kind === 'emoji') { if (!c.value.trim() || c.value.length > 32) throw new Error('Invalid emoji.'); }
        else if (c.kind === 'gif') { if (!c.providerId.trim() || !c.localUri.startsWith('file://') || !Number.isFinite(c.durationMs) || c.durationMs <= 0) throw new Error('Invalid GIF.'); }
        else if (c.kind === 'mention') { if (!c.userId.trim() || !c.label.trim()) throw new Error('Invalid mention.'); }
        else if (c.kind === 'location') { if (!c.placeId.trim() || !c.label.trim() || !Number.isFinite(c.latitude) || Math.abs(c.latitude) > 90 || !Number.isFinite(c.longitude) || Math.abs(c.longitude) > 180) throw new Error('Invalid location.'); }
        else if (c.kind === 'link') { const url = new URL(c.url); if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password || !c.label.trim()) throw new Error('Invalid link.'); }
        else throw new Error('Unsupported sticker.');
      }
    } else {
      throw new Error('Unsupported layer.');
    }
  }
}
export function createComposition(id: string, background: Background): Composition {
  const value: Composition = { schemaVersion: 1, id, revision: 0, canvas: STORY_CANVAS, background, layers: [] };
  validateComposition(value);
  return value;
}
export function reviseComposition(current: Composition, changes: Pick<Composition, 'background' | 'layers'>): Composition {
  validateComposition(current);
  const next = { ...current, ...changes, revision: current.revision + 1 };
  validateComposition(next);
  return next;
}
export function needsVideoExport(value: Composition): boolean {
  return (value.background.kind === 'single' && value.background.asset.kind === 'video') ||
    value.layers.some(layer => layer.kind === 'sticker' && layer.content.kind === 'gif');
}
