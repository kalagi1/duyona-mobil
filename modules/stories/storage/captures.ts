import * as ImageManipulator from 'expo-image-manipulator';
import { validateRecipe, type CameraRecipe } from '../camera/modes';
import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';
import { createVideoPlayer } from 'expo-video';
import { centeredTransform, createComposition, validateComposition, type Composition, type ReshareSource } from '../core/composition';
import { validateMedia, type MediaAsset, type PhotoAsset, type VideoAsset } from '../core/media';
import { makeCollage } from '../collage/templates';
import { CREATE_BACKGROUNDS } from '../create/presets';
import type { Collage } from '../collage/model';

export type CaptureSession = Readonly<{ id: string; createdAt: number; ownerId?: number; updatedAt?: number; draftState?: 'draft' | 'discarded' | 'published'; publishedRevision?: number; composition: Composition; cameraProcessing?: CameraRecipe | null }>;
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
async function checkCopySpace(uri: string): Promise<void> {
  if (typeof FileSystem.getFreeDiskStorageAsync !== 'function') return;
  const [free, info] = await Promise.all([FileSystem.getFreeDiskStorageAsync(), FileSystem.getInfoAsync(uri)]);
  if (free < (info.exists && !info.isDirectory ? info.size : 0) + 2 * 1024 * 1024) throw new Error('Taslak için depolama alanı yetersiz. Cihazında yer açıp tekrar dene.');
}
export async function persistCapture(asset: MediaAsset, ownerId?: number, reshareSource?: ReshareSource): Promise<string> {
  checkedOwner(ownerId);
  validateMedia(asset);
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const dir = `${directory()}${id}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const ext = asset.kind === 'video' ? 'mov' : 'jpg';
  const uri = `${dir}source.${ext}`;
  // Never move/delete the original source or camera-roll asset.
  await checkCopySpace(asset.uri);
  await FileSystem.copyAsync({ from: asset.uri, to: uri });
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory || !info.size) throw new Error('Medya kaydedilemedi. Depolama alanını kontrol et.');
  const session: CaptureSession = { id, createdAt: Date.now(), updatedAt: Date.now(), ownerId: checkedOwner(ownerId), draftState: 'draft', composition: createComposition(id, { kind: 'single', asset: { ...asset, uri }, transform: centeredTransform(), muted: false }, reshareSource) };
  await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(session));
  await FileSystem.writeAsStringAsync(`${directory()}latest.json`, JSON.stringify({ id }));
  return id;
}
export async function persistCreateDraft(ownerId: number): Promise<string> {
  checkedOwner(ownerId);
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const dir = `${directory()}${id}/`;
  const now = Date.now();
  const session: CaptureSession = { id, createdAt: now, updatedAt: now, ownerId, draftState: 'draft', composition: createComposition(id, CREATE_BACKGROUNDS[0].value) };
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(session));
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
    : value.background.kind === 'collage' ? { ...value.background, cells: value.background.cells.map(cell => ({ ...cell, photo: { ...cell.photo, uri: uri(cell.photo.uri) } })) } : value.background;
  const layers = value.layers.map(layer => layer.kind === 'sticker' && layer.content.kind === 'photo' ? { ...layer, content: { ...layer.content, asset: { ...layer.content.asset, uri: uri(layer.content.asset.uri) } } } : layer.kind === 'sticker' && layer.content.kind === 'gif' ? { ...layer, content: { ...layer.content, localUri: uri(layer.content.localUri) } } : layer);
  return { ...value, background, layers, ...(value.music ? { music: { ...value.music, track: { ...value.music.track, uri: uri(value.music.track.uri) } } } : {}) };
}
export async function readCapture(id: string, ownerId?: number): Promise<CaptureSession> {
  if (!validId(id)) throw new Error('Geçersiz çekim.');
  let value: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/session.json`));
  if (ownerId !== undefined && (value.ownerId !== checkedOwner(ownerId) || value.draftState === 'discarded')) throw new Error('Taslak bu hesapta bulunamadı.');
  const manifest = value;
  try {
    const edited: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/edits.json`));
    validateComposition(edited.composition);
    if (edited.id === id && edited.composition.id === id && edited.composition.revision > value.composition.revision) value = { ...edited, ownerId: manifest.ownerId, draftState: manifest.draftState, publishedRevision: manifest.publishedRevision };
  } catch { /* The original manifest remains a recovery point. */ }
  if (ownerId !== undefined && manifest.draftState === 'published' && value.composition.revision <= (manifest.publishedRevision ?? Infinity)) throw new Error('Bu taslak paylaşıldı.');
  validateComposition(value.composition);
  if (manifest.cameraProcessing) validateRecipe(manifest.cameraProcessing);
  value = { ...value, cameraProcessing: manifest.cameraProcessing };
  value = { ...value, composition: rebaseSessionComposition(value.composition) };
  if (value.id !== id || value.composition.id !== id) throw new Error('Çekim açılamadı.');
  const assets = backgroundAssets(value.composition);
  for (const layer of value.composition.layers) if (layer.kind === 'sticker' && layer.content.kind === 'photo') assets.push(layer.content.asset);
  for (const asset of assets) {
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Çekim dosyası bulunamadı.');
  }
  for (const layer of value.composition.layers) if (layer.kind === 'sticker' && layer.content.kind === 'gif') {
    const info = await FileSystem.getInfoAsync(layer.content.localUri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Taslağın GIF dosyası bulunamadı.');
  }
  if (value.composition.music) {
    const info = await FileSystem.getInfoAsync(value.composition.music.track.uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Taslağın müzik dosyası bulunamadı.');
  }
  return value;
}
export async function latestCapture(ownerId?: number): Promise<string | null> {
  try { const { id } = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}latest.json`)); await readCapture(id, ownerId); return id; } catch { return null; }
}
export async function photoDimensions(uri: string): Promise<{ width: number; height: number }> {
  return Image.getSize(uri);
}

// Gallery collages use the same durable session and canonical composition as captures.
export async function persistCollage(photos: readonly PhotoAsset[], layout?: Collage, ownerId?: number, reshareSource?: ReshareSource): Promise<string> {
  checkedOwner(ownerId);
  const background = layout || makeCollage(photos);
  validateComposition(createComposition('layout-check', background));
  if (background.cells.length !== photos.length || background.cells.some((cell,index)=>cell.photo.uri !== photos[index].uri)) throw new Error('Geçersiz kolaj kaynakları.');
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const dir = `${directory()}${id}/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const cells = [];
  for (const [index, cell] of background.cells.entries()) {
    const uri = `${dir}photo-${index}.jpg`;
    await checkCopySpace(cell.photo.uri);
    await FileSystem.copyAsync({ from: cell.photo.uri, to: uri });
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Kolaj kaydedilemedi. Depolama alanını kontrol et.');
    cells.push({ ...cell, photo: { ...cell.photo, uri } });
  }
  const session: CaptureSession = { id, createdAt: Date.now(), updatedAt: Date.now(), ownerId: checkedOwner(ownerId), draftState: 'draft', composition: createComposition(id, { ...background, cells }, reshareSource) };
  await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(session));
  await FileSystem.writeAsStringAsync(`${directory()}latest.json`, JSON.stringify({ id }));
  return id;
}
function backgroundAssets({ background }: Composition): MediaAsset[] {
  if (background.kind === 'single') return [background.asset];
  return background.kind === 'collage' ? background.cells.map(cell => cell.photo) : [];
}

async function saveComposition(id: string, composition: Composition, ownerId?: number): Promise<void> {
  validateComposition(composition);
  const current = await readCapture(id);
  if (current.cameraProcessing) throw new Error('Kamera videosunun işlenmesini tamamla.');
  if (ownerId !== undefined && (current.ownerId !== checkedOwner(ownerId) || current.draftState === 'discarded')) throw new Error('Taslak bu hesapta bulunamadı.');
  if (composition.id !== id || composition.revision <= current.composition.revision) throw new Error('Geçersiz düzenleme sürümü.');
  // Edits may change scene placement and overlays, never switch the source media.
  const assets = (value: Composition) => backgroundAssets(value).map(asset => asset.uri);
  if (JSON.stringify(assets(current.composition)) !== JSON.stringify(assets(composition))) {
    const before = current.composition.background, after = composition.background;
    const root = `${directory()}${id}/`;
    if (before.kind !== 'single' || before.asset.kind !== 'video' || after.kind !== 'single' || after.asset.kind !== 'video' ||
        !after.asset.uri.startsWith(root) || !/^(source\.mov|(?:processed|edited)-[a-z0-9-]+\.mp4)$/.test(after.asset.uri.slice(root.length))) throw new Error('Kayıtlı medya değiştirilemez.');
    const info = await FileSystem.getInfoAsync(after.asset.uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Düzenlenen video bulunamadı.');
  }
  for (const layer of composition.layers) {
    if (layer.kind !== 'sticker' || !['gif','photo'].includes(layer.content.kind)) continue;
    const content = layer.content;
    const uri = content.kind === 'photo' ? content.asset.uri : content.kind === 'gif' ? content.localUri : '';
    const folder = content.kind === 'photo' ? 'photos' : 'stickers';
    if (!uri.startsWith(`${directory()}${id}/${folder}/`) || /[%\\]/.test(uri.slice(uri.lastIndexOf('/')+1)) || uri.includes('/../')) throw new Error('GIF bu düzenlemeye ait değil.');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('GIF dosyası bulunamadı. Yeniden seç.');
  }
  if (composition.music) {
    const uri = composition.music.track.uri;
    if (!uri.startsWith(`${directory()}${id}/audio/`) || /[%\\]/.test(uri.slice(uri.indexOf('/audio/') + 7)) || uri.includes('/../')) throw new Error('Ses dosyası bu taslağa ait değil.');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Ses dosyası bulunamadı.');
  }
  // Expo's iOS UTF-8 writer replaces atomically. Keep the original manifest for
  // recovery if another platform is interrupted during a write.
  await FileSystem.writeAsStringAsync(`${directory()}${id}/edits.json`, JSON.stringify({ ...current, updatedAt: Date.now(), composition }));
}

function checkedOwner(ownerId?: number): number | undefined {
  if (ownerId !== undefined && (!Number.isSafeInteger(ownerId) || ownerId <= 0)) throw new Error('Taslak için hesabını yükle.');
  return ownerId;
}
export type LocalDraft = { id: string; createdAt: number; updatedAt: number; session: CaptureSession | null; error?: string };
export async function listCaptureDrafts(ownerId: number): Promise<LocalDraft[]> {
  checkedOwner(ownerId);
  if (!(await FileSystem.getInfoAsync(directory())).exists) return [];
  // Recover a confirmed receipt if the app terminated before its cleanup hook.
  const published = new Map<string, number>();
  const publications = `${FileSystem.documentDirectory}duyona-stories-v1/publications/`;
  if ((await FileSystem.getInfoAsync(publications)).exists) for (const name of await FileSystem.readDirectoryAsync(publications)) {
    if (!name.startsWith(`${ownerId}-`) || !name.endsWith('.json')) continue;
    try { const job = JSON.parse(await FileSystem.readAsStringAsync(publications + name));
      if (job.ownerId === ownerId && job.story && job.composition?.id && Number.isSafeInteger(job.composition.revision)) published.set(job.composition.id, Math.max(published.get(job.composition.id) ?? -1, job.composition.revision));
    } catch { /* Keep drafts if a receipt cannot be read. */ }
  }
  const result: LocalDraft[] = [];
  for (const id of await FileSystem.readDirectoryAsync(directory())) {
    if (!validId(id)) continue;
    let manifest: CaptureSession;
    try { manifest = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/session.json`)); } catch { continue; }
    if (manifest.ownerId !== ownerId || manifest.draftState === 'discarded') continue;
    try { const session = await readCapture(id, ownerId);
      if (session.composition.revision <= (published.get(id) ?? -1)) { await completeCaptureDraft(id, ownerId, published.get(id)!); continue; }
      result.push({ id, createdAt: session.createdAt, updatedAt: session.updatedAt || session.createdAt, session }); }
    catch (error) { if (error instanceof Error && error.message === 'Bu taslak paylaşıldı.') continue; result.push({ id, createdAt: manifest.createdAt, updatedAt: manifest.updatedAt || manifest.createdAt, session: null, error: error instanceof Error ? error.message : 'Medya eksik.' }); }
  }
  return result.sort((a, b) => b.updatedAt - a.updatedAt);
}
// Keep files used by an already durable upload job until that job is resolved.
async function hasPendingPublication(id: string, ownerId: number): Promise<boolean> {
  const root = `${FileSystem.documentDirectory}duyona-stories-v1/publications/`;
  if (!(await FileSystem.getInfoAsync(root)).exists) return false;
  for (const name of await FileSystem.readDirectoryAsync(root)) {
    if (!name.startsWith(`${ownerId}-`) || !name.endsWith('.json')) continue;
    const job = JSON.parse(await FileSystem.readAsStringAsync(root + name));
    if (job.composition?.id === id && job.queue && !job.story) return true;
  }
  return false;
}
async function removeDraft(id: string, ownerId: number): Promise<void> {
  checkedOwner(ownerId); if (!validId(id)) throw new Error('Geçersiz taslak.');
  const uri = `${directory()}${id}/session.json`;
  const manifest: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(uri));
  if (manifest.ownerId !== ownerId) throw new Error('Taslak bu hesapta bulunamadı.');
  if (await hasPendingPublication(id, ownerId)) throw new Error('Paylaşımı devam eden taslak silinemez.');
  // Tombstone first, so interrupted deletion never revives a discarded draft.
  await FileSystem.writeAsStringAsync(uri, JSON.stringify({ ...manifest, draftState: 'discarded' }));
  await FileSystem.deleteAsync(`${directory()}${id}/`, { idempotent: true });
}
async function completeDraft(id: string, ownerId: number, revision: number): Promise<void> {
  checkedOwner(ownerId); if (!validId(id)) throw new Error('Geçersiz taslak.');
  const uri = `${directory()}${id}/session.json`;
  const manifest: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(uri));
  if (manifest.ownerId !== ownerId) return;
  // A newer edit made while the previous revision uploaded is still a draft.
  const latest = await readCapture(id);
  if (latest.composition.revision > revision) return;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify({ ...manifest, draftState: 'published', publishedRevision: revision }));
  // Retain source files for durable receipts and another queued audience. They
  // are private app files, never Photos originals, and no longer shown as drafts.
}

const sessionWrites = new Map<string, Promise<unknown>>();
function serialize<T>(id: string, work: () => Promise<T>): Promise<T> {
  const job = (sessionWrites.get(id) || Promise.resolve()).catch(() => {}).then(work);
  sessionWrites.set(id, job);
  void job.finally(() => { if (sessionWrites.get(id) === job) sessionWrites.delete(id); }).catch(() => {});
  return job;
}
export function saveCaptureComposition(id: string, composition: Composition, ownerId?: number): Promise<void> { return serialize(id, () => saveComposition(id, composition, ownerId)); }
export function removeCaptureDraft(id: string, ownerId: number): Promise<void> { return serialize(id, () => removeDraft(id, ownerId)); }
export function completeCaptureDraft(id: string, ownerId: number, revision: number): Promise<void> { return serialize(id, () => completeDraft(id, ownerId, revision)); }


export async function beginCameraProcessing(asset: VideoAsset, recipe: CameraRecipe, ownerId: number): Promise<CaptureSession> {
  validateRecipe(recipe);
  const id = await persistCapture(asset, ownerId);
  const session = await readCapture(id, ownerId);
  const pending: CaptureSession = { ...session, cameraProcessing: recipe };
  // Original source is durable before any native transformation begins.
  await FileSystem.writeAsStringAsync(`${directory()}${id}/session.json`, JSON.stringify(pending));
  return pending;
}
export function completeCameraProcessing(id: string, asset: VideoAsset, ownerId: number): Promise<void> {
  return serialize(id, async () => {
    validateMedia(asset);
    if (asset.kind !== 'video') throw new Error('İşlenen kamera çıktısı video olmalı.');
    const session = await readCapture(id, ownerId);
    if (!session.cameraProcessing || session.composition.revision !== 0 || session.draftState !== 'draft' || session.composition.layers.length || session.composition.background.kind !== 'single') throw new Error('Kamera taslağı artık işlenemez.');
    const dir = `${directory()}${id}/`, uri = `${dir}processed-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`;
    await checkCopySpace(asset.uri);
    await FileSystem.copyAsync({ from: asset.uri, to: uri });
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('İşlenen video taslağa kaydedilemedi. Orijinal kayıt korunuyor.');
    await FileSystem.writeAsStringAsync(`${dir}camera-original.json`, JSON.stringify(session));
    const next: CaptureSession = { ...session, cameraProcessing: null, updatedAt: Date.now(), composition: createComposition(id, { ...session.composition.background, muted: !asset.hasAudio, asset: { ...asset, uri } }) };
    // Atomic manifest replacement commits the processed file; raw source stays untouched.
    await FileSystem.writeAsStringAsync(`${dir}session.json`, JSON.stringify(next));
  });
}

export async function persistEditedVideo(id: string, asset: VideoAsset, ownerId?: number): Promise<VideoAsset> {
  await readCapture(id, ownerId);
  validateMedia(asset);
  const uri = `${directory()}${id}/edited-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`;
  try {
    await checkCopySpace(asset.uri);
    await FileSystem.copyAsync({ from: asset.uri, to: uri });
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size) throw new Error('Düzenlenen video taslağa kaydedilemedi.');
    return { ...asset, uri };
  } catch (error) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    throw error;
  }
}

// Persist bounded working copies; camera-roll originals are never changed.
export async function persistCollagePhoto(id: string, asset: PhotoAsset, ownerId?: number, cutout = false): Promise<PhotoAsset> {
  await readCapture(id, ownerId);
  validateMedia(asset);
  await checkCopySpace(asset.uri);
  const dir = `${directory()}${id}/photos/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  if (cutout) {
    const uri = `${dir}${asset.id}.png`;
    await FileSystem.copyAsync({ from: asset.uri, to: uri });
    return { ...asset, uri };
  }
  const size = Math.max(asset.width,asset.height);
  const resized = await ImageManipulator.manipulateAsync(asset.uri, size > 2048 ? [{ resize: asset.width >= asset.height ? {width:2048} : {height:2048} }] : [], {compress:.95,format:ImageManipulator.SaveFormat.JPEG});
  const uri = `${dir}${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}.jpg`;
  await FileSystem.copyAsync({from:resized.uri,to:uri});
  return {...asset,uri,width:resized.width,height:resized.height};
}
