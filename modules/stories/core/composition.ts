import { originalFilter, type FilterSettings } from '../filters/model';
import { validAnimation } from '../editor/animation';
import { FRAME_STYLES, isPhoto } from '../collage/creative/model';
import { validateCaptions, type Captions } from '../captions/model';
import { validateMusic, type Music } from '../audio/model';
import { MAX_COLLAGE_PHOTOS, STORY_CANVAS } from '../config';
import type { Collage } from '../collage/model';
import type { Layer, Transform } from '../editor/model';
import { validateMedia, type MediaAsset } from './media';
import { isWidget, validWidget } from '../stickers/widgets';
import { validMentions } from '../editor/mentions';

import type { ColorBackground } from '../create/presets';

export type Background = Readonly<{ kind: 'single'; asset: MediaAsset; transform: Transform; muted: boolean }> | Collage | ColorBackground;
export type ReshareSource = Readonly<{ kind: 'story' | 'post'; id: number }>;
export type Composition = Readonly<{
  schemaVersion: 1;
  id: string;
  revision: number;
  canvas: typeof STORY_CANVAS;
  background: Background;
  layers: readonly Layer[];
  captions?: Captions | null;
  music?: Music | null;
  originalVolume?: number;
  reshareSource?: ReshareSource;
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
  if (value.captions) { if(value.background.kind!=='single'||value.background.asset.kind!=='video')throw new Error('Altyazı için video gerekli.');validateCaptions(value.captions,value.background.asset.durationMs); }
  if (value.reshareSource && (!['story', 'post'].includes(value.reshareSource.kind) || !Number.isSafeInteger(value.reshareSource.id) || value.reshareSource.id < 1)) throw new Error('Hikâye kaynağı geçersiz.');
  if (value.music) validateMusic(value.music);
  if (value.originalVolume !== undefined && (!Number.isFinite(value.originalVolume) || value.originalVolume < 0 || value.originalVolume > 1)) throw new Error('Geçersiz video ses seviyesi.');
  if (value.layers.filter(layer => layer.kind === 'sticker' && layer.content.kind === 'chain').length > 1) throw new Error('Bir hikâyede yalnızca bir Sen de Ekle sticker’ı olabilir.');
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
  } else if (background.kind === 'color') {
    if (!Array.isArray(background.colors) || ![1, 2].includes(background.colors.length) ||
        !Array.from(background.colors).every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color))) throw new Error('Geçersiz Story arka planı.');
  } else {
    throw new Error('Unsupported background.');
  }
  if (value.layers.filter(isPhoto).length > 8) throw new Error('Bir Story’ye en fazla 8 serbest fotoğraf ekleyebilirsin.');
  const ids = new Set<string>();
  for (const layer of value.layers) {
    if (!layer.id.trim() || ids.has(layer.id)) throw new Error('Layer IDs must be unique.');
    ids.add(layer.id);
    if (layer.kind === 'stroke') {
      if (!['brush', 'eraser'].includes(layer.tool) || !/^#[0-9a-f]{3,8}$/i.test(layer.color) || !Number.isFinite(layer.width) || layer.width <= 0 || layer.width > 1 || !layer.points.length || layer.points.length > 4096 ||
        layer.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('Invalid stroke.');
    } else if (layer.kind === 'text' || layer.kind === 'sticker') {
      validateTransform(layer.transform);
      const animation = layer.animation;
      if (animation && !validAnimation(animation)) throw new Error('Geçersiz animasyon zamanlaması.');
      if (!Number.isFinite(layer.width) || layer.width <= 0) throw new Error('Invalid layer width.');
      if (layer.kind === 'sticker' && (!Number.isFinite(layer.height) || layer.height <= 0)) throw new Error('Invalid sticker height.');
      if (layer.kind === 'text') {
        if (layer.mentions !== undefined && !validMentions(layer.text, layer.mentions)) throw new Error('Invalid text mentions.');
        if (!Number.isFinite(layer.fontSize) || layer.fontSize <= 0 || layer.fontSize > 1) throw new Error('Invalid font size.');
        if (!layer.text.trim() || layer.text.length > 800 || !['system', 'classic', 'modern', 'serif', 'typewriter', 'handwritten'].includes(layer.fontId) || !['left', 'center', 'right'].includes(layer.alignment) || !/^#[0-9a-f]{3,8}$/i.test(layer.color) || layer.background !== null && !/^#[0-9a-f]{3,8}$/i.test(layer.background)) throw new Error('Invalid text.');
      }
      if (layer.kind === 'sticker') {
        if (layer.appearance !== undefined && !['paper','clear','brand','dark'].includes(layer.appearance)) throw new Error('Invalid sticker appearance.');
        const c = layer.content;
        if (c.kind === 'photo' && c.cornerRadius !== undefined && (!Number.isFinite(c.cornerRadius) || c.cornerRadius < 0 || c.cornerRadius > .5)) throw new Error('Geçersiz fotoğraf köşesi.');
        if (c.kind === 'photo') { validateMedia(c.asset); validateTransform(c.crop); if (c.asset.kind !== 'photo' || !c.asset.uri.startsWith('file://') || !FRAME_STYLES.includes(c.frame) || !/^#[0-9a-f]{6}$/i.test(c.color) || !Number.isFinite(c.thickness) || c.thickness < 0 || c.thickness > .12 || c.crop.scale < 1 || c.crop.scale > 4) throw new Error('Geçersiz kolaj fotoğrafı.'); }
        else if (isWidget(c)) { if(!validWidget(c))throw new Error('Invalid interactive sticker.'); }
        else if (c.kind === 'emoji') { if (!c.value.trim() || c.value.length > 32) throw new Error('Invalid emoji.'); }
        else if (c.kind === 'gif') { if (!c.providerId.trim() || !c.localUri.startsWith('file://') || !Number.isFinite(c.durationMs) || c.durationMs <= 0) throw new Error('Invalid GIF.'); }
        else if (c.kind === 'music') { if (!c.trackId.trim() || !c.label.trim() || c.label.length > 120 || c.artist.length > 120 || !value.music || c.trackId !== value.music.track.id || c.label !== value.music.track.title || c.artist !== value.music.track.artist) throw new Error('Müzik sticker’ı seçili parçayla eşleşmiyor.'); }
        else if (c.kind === 'chain') { if (!c.label.trim() || c.label.length > 80 || c.sourceStoryId !== undefined && (!Number.isSafeInteger(c.sourceStoryId) || c.sourceStoryId <= 0)) throw new Error('Zincir sticker’ı geçersiz.'); }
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
export function createComposition(id: string, background: Background, reshareSource?: ReshareSource): Composition {
  const value: Composition = { schemaVersion: 1, id, revision: 0, canvas: STORY_CANVAS, background, layers: [], ...(reshareSource ? { reshareSource } : {}) };
  validateComposition(value);
  return value;
}
export function reviseComposition(current: Composition, changes: Pick<Composition, 'background' | 'layers'> & Partial<Pick<Composition, 'music' | 'originalVolume' | 'captions'>>): Composition {
  validateComposition(current);
  const next = { ...current, ...changes, revision: current.revision + 1 };
  validateComposition(next);
  return next;
}
// Android'de paylasima engel olan icerigi soyler. videoEncoder: bu uygulama surumunde video kodlayici var mi
// (export/native.ts videoExportAvailable). GIF, animasyon, altyazi ve filtreyi Android henuz cizemiyor.
export function androidBlocker(value: Composition, videoEncoder: boolean): string {
  if (!videoEncoder && (needsVideoExport(value) || value.captions?.burnIn)) return 'Android’de şimdilik video, müzik, GIF ve animasyonlu hikâye paylaşılamıyor ve kaydedilemiyor.';
  if (value.captions?.burnIn || value.layers.some(moves)) return 'Android’de şimdilik GIF, animasyon ve videoya yazılan altyazı içeren hikâye paylaşılamıyor ve kaydedilemiyor.';
  const bg = value.background;
  const media = bg.kind === 'collage' ? bg.cells.map(cell => cell.photo) : bg.kind === 'single' ? [bg.asset] : [];
  if (media.some(asset => !originalFilter((asset as { filter?: FilterSettings }).filter))) return 'Android’de filtreli fotoğraf ve video henüz paylaşılamıyor ve kaydedilemiyor.';
  return '';
}
const moves = (layer: Layer) => layer.kind !== 'stroke' && (!!layer.animation || layer.kind === 'sticker' && layer.content.kind === 'gif');
export function needsVideoExport(value: Composition): boolean {
  return !!value.music || (value.background.kind === 'single' && value.background.asset.kind === 'video') || value.layers.some(moves);
}
