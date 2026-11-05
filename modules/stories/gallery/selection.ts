import { MAX_COLLAGE_PHOTOS } from '../config';
import { validateMedia, type MediaAsset } from '../core/media';
export type GalleryPage = Readonly<{ items: readonly MediaAsset[]; nextCursor: string | null }>;
export type GalleryAccess = 'unknown' | 'full' | 'limited' | 'denied' | 'blocked';
export function validateSelection(items: readonly MediaAsset[]): void {
  if (!items.length || items.length > MAX_COLLAGE_PHOTOS) throw new Error('Select 1–6 photos or one video.');
  const ids = new Set<string>();
  for (const item of items) {
    validateMedia(item);
    if (ids.has(item.id)) throw new Error('Duplicate media selection.');
    ids.add(item.id);
    if (item.kind === 'video' && items.length !== 1) throw new Error('Video cannot be combined with other media.');
  }
}
// The gallery adapter resolves iCloud/ph:// assets into app-owned local files before
// the editor opens. Selection goes directly to the editor, without a preview route.
