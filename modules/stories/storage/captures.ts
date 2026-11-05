import * as FileSystem from 'expo-file-system/legacy';
import { Image } from 'react-native';
import { createVideoPlayer } from 'expo-video';
import { centeredTransform, createComposition, validateComposition, type Composition } from '../core/composition';
import { validateMedia, type MediaAsset } from '../core/media';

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
export async function readCapture(id: string): Promise<CaptureSession> {
  if (!validId(id)) throw new Error('Geçersiz çekim.');
  const value: CaptureSession = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}${id}/session.json`));
  validateComposition(value.composition);
  if (value.id !== id || value.composition.background.kind !== 'single') throw new Error('Çekim açılamadı.');
  const info = await FileSystem.getInfoAsync(value.composition.background.asset.uri);
  if (!info.exists) throw new Error('Çekim dosyası bulunamadı.');
  return value;
}
export async function latestCapture(): Promise<string | null> {
  try { const { id } = JSON.parse(await FileSystem.readAsStringAsync(`${directory()}latest.json`)); await readCapture(id); return id; } catch { return null; }
}
export async function photoDimensions(uri: string): Promise<{ width: number; height: number }> {
  return Image.getSize(uri);
}
