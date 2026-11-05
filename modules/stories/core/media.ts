import { validateFilter, type FilterSettings } from '../filters/model';
export type PhotoAsset = Readonly<{
  id: string;
  filter?: FilterSettings;
  kind: 'photo';
  uri: string;
  width: number;
  height: number;
}>;
export type VideoAsset = Readonly<{
  id: string;
  filter?: FilterSettings;
  kind: 'video';
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  hasAudio: boolean;
  coverTimeMs?: number;
}>;
export type MediaAsset = PhotoAsset | VideoAsset;

export function validateMedia(asset: MediaAsset): void {
  if (asset.filter) validateFilter(asset.filter);
  if (!asset.id.trim() || !asset.uri.trim()) throw new Error('Media identity and URI are required.');
  if (!['photo', 'video'].includes(asset.kind)) throw new Error('Unsupported media kind.');
  if (![asset.width, asset.height].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('Media dimensions must be positive.');
  }
  if (asset.kind === 'video' && asset.coverTimeMs !== undefined && (!Number.isFinite(asset.coverTimeMs) || asset.coverTimeMs < 0 || asset.coverTimeMs >= asset.durationMs)) throw new Error('Kapak zamanı video içinde olmalı.');
  if (asset.kind === 'video' && (!Number.isFinite(asset.durationMs) || asset.durationMs <= 0)) {
    throw new Error('Video duration must be positive.');
  }
}
