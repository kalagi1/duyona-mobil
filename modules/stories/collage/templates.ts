import { centeredTransform } from '../core/composition';
import type { PhotoAsset } from '../core/media';
import { validateSelection } from '../gallery/selection';
import type { Collage, CollageCell } from './model';
export type CollageTemplate = Readonly<{ id: string; label: string; frames: readonly CollageCell['frame'][] }>;
function rows(counts: readonly number[]): CollageCell['frame'][] {
  return counts.flatMap((count, row) => Array.from({ length: count }, (_, col) => ({ x: col / count, y: row / counts.length, width: 1 / count, height: 1 / counts.length })));
}
export function collageTemplates(count: number): readonly CollageTemplate[] {
  if (!Number.isInteger(count) || count < 2 || count > 6) throw new Error('Kolaj için 2–6 fotoğraf seç.');
  const counts: Record<number, number[]> = { 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [1, 2, 2], 6: [2, 2, 2] };
  const grid = rows(counts[count]);
  const split = count === 4 ? rows([1, 3]) : grid.map(f => ({ x: f.y, y: f.x, width: f.height, height: f.width }));
  return [{ id: `grid-${count}`, label: 'Dengeli', frames: grid }, { id: `split-${count}`, label: 'Vurgu', frames: split }];
}
export function makeCollage(photos: readonly PhotoAsset[], templateId = `grid-${photos.length}`): Collage {
  validateSelection(photos);
  const template = collageTemplates(photos.length).find(value => value.id === templateId);
  if (!template) throw new Error('Geçersiz kolaj şablonu.');
  return { kind: 'collage', templateId, cells: photos.map((photo, index) => ({ id: `cell-${index}`, photo, frame: template.frames[index], transform: centeredTransform() })) };
}

// Layout changes only replace cell rectangles. Keep identity, source, placement
// and layer references intact; switching back must not destroy the user's crop.
export function switchCollageTemplate(collage: Collage, templateId: string): Collage {
  const template = collageTemplates(collage.cells.length).find(value => value.id === templateId);
  if (!template) throw new Error('Geçersiz kolaj şablonu.');
  if (collage.templateId === templateId) return collage;
  return { ...collage, templateId, cells: collage.cells.map((cell, index) => ({ ...cell, frame: template.frames[index] })) };
}
