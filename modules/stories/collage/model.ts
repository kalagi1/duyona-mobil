import type { PhotoAsset } from '../core/media';
import type { Transform } from '../editor/model';
export type CollageCell = Readonly<{
  id: string;
  photo: PhotoAsset;
  // A normalized rectangle on the canvas. All content is clipped to this cell.
  frame: Readonly<{ x: number; y: number; width: number; height: number }>;
  // Relative to the cell, not the whole canvas; initial placement is cover/center.
  transform: Transform;
}>;
export type Collage = Readonly<{ kind: 'collage'; templateId: string; cells: readonly CollageCell[] }>;
