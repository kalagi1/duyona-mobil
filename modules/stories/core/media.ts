export type PhotoAsset = Readonly<{
  id: string;
  kind: 'photo';
  uri: string;
  width: number;
  height: number;
}>;
export type VideoAsset = Readonly<{
  id: string;
  kind: 'video';
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  hasAudio: boolean;
}>;
export type MediaAsset = PhotoAsset | VideoAsset;

export function validateMedia(asset: MediaAsset): void {
  if (!asset.id.trim() || !asset.uri.trim()) throw new Error('Media identity and URI are required.');
  if (!['photo', 'video'].includes(asset.kind)) throw new Error('Unsupported media kind.');
  if (![asset.width, asset.height].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('Media dimensions must be positive.');
  }
  if (asset.kind === 'video' && (!Number.isFinite(asset.durationMs) || asset.durationMs <= 0)) {
    throw new Error('Video duration must be positive.');
  }
}
