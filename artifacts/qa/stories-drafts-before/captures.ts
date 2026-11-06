import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';
import { createVideoPlayer } from 'expo-video';
import { centeredTransform, createComposition, validateComposition, type Composition } from '../core/composition';
import { validateMedia, type MediaAsset, type PhotoAsset } from '../core/media';
import { makeCollage } from '../collage/templates';
import type { Collage } from '../collage/model';

export type CaptureSession = Readonly<{ id: string; createdAt: number; composition: Composition }>;
const directory = () => {
  if (!FileSystem.documentDirectory) throw new Error('Cihaz depolama alanına erişilemiyor.');
  return `${FileSystem.documentDirectory}duyona-stories-v1/captures/`;
};
const validId = (id: string) => /^[a-z0-9-]+$/.test(id);
export async function inspectVideo(uri: string): Promise<Omit<Extract<MediaAsset, { kind: 'video' }>, 'id'>> {
  // Preserve the original recording before metadata inspection; a decoder error
  // must never discard the user's only capture. These files are not exported.
  const incoming = `${directory()}incoming/`;
  await FileSystem.makeDirectoryAsync(incoming, { intermediates: true });
  const localUri = `${incoming}${Date.now()}-${Math.random().toString(36).slice(2)}.mov`;
  await FileSystem.copyAsync({ from: uri, to: localUri });
  uri = localUri;
  const player = createVideoPlayer(null);
  try {
    const metadata = await new Promise<Omit<Extract<MediaAsset, { kind: 'video' }>, 'id'>>((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error('Video bilgisi okunamadı. Medya korunuyor.')); }, 15000);
      const loaded = player.addListener('sourceLoad', data => {
        const size = data.availableVideoTracks[0]?.size;
        if (!size || data.duration <= 0) { cleanup(); reject(new Error('Geçerli video kaydı bulunamadı.')); return; }
        const result = { kind: 'video' as const, uri, width: size.width, height: size.height, durationMs: data.duration * 1000, hasAudio: data.availableAudioTracks.length > 0 };
        cleanup(); resolve(result);
      });
      const errors = player.addListener('statusChange', data => { if (data.status === 'error') { cleanup(); reject(new Error('Video açılamadı.')); } });
      function cleanup() { clearTimeout(timer); loaded.remove(); errors.remove(); }
      player.replaceAsync({ uri }).catch(error => { cleanup(); reject(error); });
    });
    const [thumbnail] = await player.generateThumbnailsAsync(0);
    if (!thumbnail) throw new Error('Video karesi çözülemedi. Kayıt cihazında korunuyor.');
    const result = { ...metadata, width: thumbnail.width, height: thumbnail.height };
    thumbnail.release();
    return result;
  } finally { player.release(); }
}
export async function persistCapture(asset: MediaAsset): Promise<string> {
  validateMedia(asset);
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const dir = `${directory()}${id}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const ext = asset.kind === 'video' ? 'mov' : 'jpg';
  const uri = `${dir}source.${ext}`;
  // Never move/delete the original source or camera-roll asset.
  await FileSystem.copyAsync({ from: asset.uri, to: uri });
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory || !info.size) throw new Error('Medya kaydedilemedi. Depolama alanını kontrol et.');
  const session: CaptureSession = { id, createdAt: Date.now(), composition: createComposition(id, { kind: 'single', asset: { ...asset, uri }, transform: centeredTransform(), muted: false }) };
  await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(session));
  await FileSystem.writeAsStringAsync(`${directory()}latest.json`, JSON.stringify({ id }));
  return id;
}
// iOS can relocate the app data container during a development update. Only
// rebase files owned by this session; never rewrite or move source media.
export function rebaseSessionComposition(value: Composition): Composition {
  const marker = `/duyona-stories-v1/captures/${value.id}/`;
  const uri = (stored: string) => {
    if (!stored.startsWith('file://')) return stored;
    const index = stored.indexOf(marker);
    if (index < 0) return stored;
    const suffix = stored.slice(index + marker.length);
    if (!suffix || suffix.split('/').some(part => !part || part === '.' || part === '..') || /[%\\]/.test(suffix)) throw new Error('Geçersiz oturum dosyası.');
    return `${directory()}${value.id}/${suffix}`;
  };
  const background = value.background.kind === 'single'
    ? { ...value.background, asset: { ...value.background.asset, uri: uri(value.background.asset.uri) } }
    : { ...value.background, cells: value.background.cells.map(cell => ({ ...cell, photo: { ...cell.photo, uri: uri(cell.photo.uri) } })) };
  const layers = value.layers.map(layer => layer.kind === 'sticker' && layer.content.kind === 'gif' ? { ...layer, content: { ...layer.content, localUri: uri(layer.content.localUri) } } : layer);
  return { ...value, background, layers };
}
export async function readCapture(id: string): Promise<CaptureSession> {
  if (!validId(id)) throw new Error('Geçersiz çekim.');
  let value: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/session.json`));
  try {
    const edited: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/edits.json`));
    validateComposition(edited.composition);
    if (edited.id === id && edited.composition.id === id && edited.composition.revision > value.composition.revision) value = edited;
  } catch { /* The original manifest remains a recovery point. */ }
  validateComposition(value.composition);
  value = { ...value, composition: rebaseSessionComposition(value.composition) };
  if (value.id !== id || value.composition.id !== id) throw new Error('Çekim açılamadı.');
  const assets = value.composition.background.kind === 'single' ? [value.composition.background.asset] : value.composition.background.cells.map(cell => cell.photo);
  for (const asset of assets) {
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Çekim dosyası bulunamadı.');
  }
  return value;
}
export async function latestCapture(): Promise<string | null> {
  try { const { id } = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}latest.json`)); await readCapture(id); return id; } catch { return null; }
}
export async function photoDimensions(uri: string): Promise<{ width: number; height: number }> {
  return Image.getSize(uri);
}

// Gallery collages use the same durable session and canonical composition as captures.
export async function persistCollage(photos: readonly PhotoAsset[], layout?: Collage): Promise<string> {
  const background = layout || makeCollage(photos);
  validateComposition(createComposition('layout-check', background));
  if (background.cells.length !== photos.length || background.cells.some((cell,index)=>cell.photo.uri !== photos[index].uri)) throw new Error('Geçersiz kolaj kaynakları.');
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const dir = `${directory()}${id}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const cells = [];
  for (const [index, cell] of background.cells.entries()) {
    const uri = `${dir}photo-${index}.jpg`;
    await FileSystem.copyAsync({ from: cell.photo.uri, to: uri });
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Kolaj kaydedilemedi. Depolama alanını kontrol et.');
    cells.push({ ...cell, photo: { ...cell.photo, uri } });
  }
  const session: CaptureSession = { id, createdAt: Date.now(), composition: createComposition(id, { ...background, cells }) };
  await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(session));
  await FileSystem.writeAsStringAsync(`${directory()}latest.json`, JSON.stringify({ id }));
  return id;
}
export async function saveCaptureComposition(id: string, composition: Composition): Promise<void> {
  validateComposition(composition);
  const current = await readCapture(id);
  if (composition.id !== id || composition.revision <= current.composition.revision) throw new Error('Geçersiz düzenleme sürümü.');
  // Edits may change scene placement and overlays, never switch the source media.
  const assets = (value: Composition) => value.background.kind === 'single' ? [value.background.asset.uri] : value.background.cells.map(cell => cell.photo.uri);
  if (JSON.stringify(assets(current.composition)) !== JSON.stringify(assets(composition))) throw new Error('Kayıtlı medya değiştirilemez.');
  for (const layer of composition.layers) {
    if (layer.kind !== 'sticker' || layer.content.kind !== 'gif') continue;
    const uri = layer.content.localUri;
    if (!uri.startsWith(`${directory()}${id}/stickers/`) || uri.includes('/../')) throw new Error('GIF bu düzenlemeye ait değil.');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('GIF dosyası bulunamadı. Yeniden seç.');
  }
  // Expo's iOS UTF-8 writer replaces atomically. Keep the original manifest for
  // recovery if another platform is interrupted during a write.
  await FileSystem.writeAsStringAsync(`${directory()}${id}/edits.json`, JSON.stringify({ ...current, composition }));
}
