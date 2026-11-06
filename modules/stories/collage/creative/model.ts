import type { PhotoAsset } from '../../core/media';
import type { Layer, Transform } from '../../editor/model';
export const FRAME_STYLES = ['plain', 'polaroid', 'border', 'rounded', 'film', 'analog'] as const;
export type PhotoContent = Readonly<{ kind: 'photo'; cutout?: boolean; cornerRadius?: number; asset: PhotoAsset; crop: Transform; frame: typeof FRAME_STYLES[number]; color: string; thickness: number }>;
export type PhotoLayer = Extract<Layer, { kind: 'sticker' }> & { content: PhotoContent };
export const isPhoto = (layer: Layer): layer is PhotoLayer => layer.kind === 'sticker' && layer.content.kind === 'photo';
export function photoLayer(asset: PhotoAsset, id: string): PhotoLayer {
  return { id, kind: 'sticker', width: .56, height: .38, transform: { x: .5, y: .5, scale: 1, rotation: 0 }, content: { kind: 'photo', asset, crop: { x: .5, y: .5, scale: 1, rotation: 0 }, frame: 'plain', color: '#FFFFFF', thickness: 0, cornerRadius: 0 } };
}
export function cyclePhotoCorners(layer: PhotoLayer): PhotoLayer {
  if (layer.content.cutout) return layer;
  const radii = [0, .08, .25, .5];
  const current = layer.content.cornerRadius ?? (layer.content.frame === 'rounded' ? .08 : 0);
  const cornerRadius = radii[(radii.indexOf(current) + 1) % radii.length];
  return { ...layer, content: { ...layer.content, frame: 'plain', thickness: 0, cornerRadius } };
}
export function frameInsets(content: PhotoContent, width: number, height: number) {
  const radius = content.cornerRadius ?? (content.frame === 'rounded' ? .08 : 0);
  return { left: 0, top: 0, width, height, radius: Math.min(width, height) * radius };
}
export const CREATIVE_TEMPLATES = [
  { id: 'minimal', label: 'Minimal', frame: 'border', title: 'Küçük anlar', positions: [[.28,.36,.43,.31,-.04],[.72,.66,.43,.31,.04]] },
  { id: 'editorial', label: 'Editorial', frame: 'plain', title: 'GÜNLÜK / 01', positions: [[.42,.4,.7,.44,0],[.7,.73,.4,.26,0]] },
  { id: 'polaroid', label: 'Polaroid', frame: 'polaroid', title: 'Birlikte', positions: [[.32,.38,.51,.35,-.12],[.68,.64,.51,.35,.13]] },
  { id: 'diary', label: 'Fotoğraf günlüğü', frame: 'analog', title: 'Bugünden kalan', positions: [[.32,.34,.49,.29,-.05],[.68,.62,.49,.29,.05],[.3,.79,.3,.18,-.08]] },
  { id: 'before-after', label: 'Önce / Sonra', frame: 'border', title: 'ÖNCE / SONRA', positions: [[.26,.52,.46,.38,0],[.74,.52,.46,.38,0]] },
  { id: 'moodboard', label: 'Moodboard', frame: 'film', title: 'Ruh hâli', positions: [[.28,.32,.43,.28,-.08],[.72,.39,.43,.29,.09],[.37,.67,.5,.32,.05],[.78,.77,.31,.23,-.1]] },
] as const;
type Template = typeof CREATIVE_TEMPLATES[number];
type Position = readonly [number, number, number, number, number];

export function creativePositions(template: Template, count: number): Position[] {
  const featured: Position[] = template.positions.slice(0, count);
  const extra = count - featured.length;
  if (extra <= 0) return featured;

  // Keep the featured arrangement and use a separate strip for extra photos.
  const columns = Math.min(3, extra);
  const rows = Math.ceil(extra / columns);
  const featuredScale = rows === 1 ? .78 : .65;
  const positions = featured.map(([x, y, width, height, rotation]): Position =>
    [x, .13 + (y - .13) * featuredScale, width * featuredScale, height * featuredScale, rotation]);
  for (let i = 0; i < extra; i++) {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, extra - row * columns);
    positions.push([.5 + (i % columns - (inRow - 1) / 2) * .29, rows === 1 ? .86 : .74 + row * .14, .26, .12, 0]);
  }
  return positions;
}

export function applyCreativeTemplate(layers: readonly Layer[], templateId: string): readonly Layer[] {
  const template = CREATIVE_TEMPLATES.find(t => t.id === templateId);
  if (!template) throw new Error('Kolaj şablonu bulunamadı.');
  if (!layers.some(isPhoto)) throw new Error('Önce en az bir fotoğraf ekle.');
  const count = layers.filter(isPhoto).length;
  const positions = creativePositions(template, count);
  let index = 0;
  return layers.filter(layer => layer.kind !== 'text' || !layer.id.startsWith('collage-title-')).map(layer => {
    if (!isPhoto(layer)) return layer;
    const [x, y, width, height, rotation] = positions[index++];
    const content = layer.content.cutout ? layer.content : { ...layer.content, frame: 'plain' as const, thickness: 0 };
    return { ...layer, width, height, transform: { x, y, scale: 1, rotation }, content };
  });
}
