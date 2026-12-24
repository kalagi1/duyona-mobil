import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import { exportNative, nativeError } from '../export/native';
import { readCapture } from '../storage/captures';
import { MAX_AUDIO_BYTES, validateMusic, type AudioTrack } from './model';
const directory = (sessionId: string) => {
  if (!/^[a-z0-9-]+$/.test(sessionId) || !FileSystem.documentDirectory) throw new Error('Ses taslağına erişilemiyor.');
  return `${FileSystem.documentDirectory}duyona-stories-v1/captures/${sessionId}/audio/`;
};
export async function listTracks(sessionId: string, ownerId?: number): Promise<AudioTrack[]> {
  await readCapture(sessionId, ownerId);
  const dir = directory(sessionId);
  if (!(await FileSystem.getInfoAsync(dir)).exists) return [];
  const tracks: AudioTrack[] = [];
  for (const name of await FileSystem.readDirectoryAsync(dir)) {
    if (!/^[a-z0-9-]+\.json$/.test(name)) continue;
    try {
      const saved: AudioTrack = JSON.parse(await FileSystem.readAsStringAsync(dir + name));
      const ext = saved.uri.split('.').pop();
      if (!/^(mp3|m4a|aac|wav|aif|aiff|caf)$/.test(ext || '') || saved.id !== name.slice(0,-5)) continue;
      const track = { ...saved, uri: `${dir}${saved.id}.${ext}` };
      validateMusic({ track, startMs: 0, endMs: 1000, volume: 1, rights: { basis: 'owner', version: 1, confirmedAt: 1 } });
      const info = await FileSystem.getInfoAsync(track.uri);
      if (info.exists && !info.isDirectory && info.size > 0 && info.size <= MAX_AUDIO_BYTES) tracks.push(track);
    } catch { /* An interrupted import must not hide the other tracks. */ }
  }
  return tracks;
}
export async function importTrack(sessionId: string, ownerId?: number): Promise<AudioTrack | null> {
  const native = exportNative();
  if (native.audioVersion !== 1 || !native.inspectAudioAsync) throw new Error('Müzik için uygulamanın güncel sürümünü yükle.');
  await readCapture(sessionId, ownerId);
  const result = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], multiple: false, copyToCacheDirectory: true });
  if (result.canceled) return null;
  const source = result.assets[0], ext = source.name.split('.').pop()?.toLowerCase();
  if (!ext || !['mp3','m4a','aac','wav','aif','aiff','caf'].includes(ext)) {
    if (FileSystem.cacheDirectory && source.uri.startsWith(FileSystem.cacheDirectory)) await FileSystem.deleteAsync(source.uri, { idempotent: true }).catch(() => {});
    throw new Error('MP3, M4A, AAC, WAV, AIFF veya CAF seç.');
  }
  const dir = directory(sessionId), id = `audio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`, uri = `${dir}${id}.${ext}`;
  try {
    const info = await FileSystem.getInfoAsync(source.uri);
    if (!info.exists || info.isDirectory || info.size <= 0 || info.size > MAX_AUDIO_BYTES) throw new Error('Ses dosyası en fazla 50 MB olabilir.');
    const free = await FileSystem.getFreeDiskStorageAsync();
    if (free < info.size + 2 * 1024 * 1024) throw new Error('Ses taslağı için cihazında yer aç.');
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    await FileSystem.copyAsync({ from: source.uri, to: uri });
    const metadata = await native.inspectAudioAsync(uri).catch(error => { throw nativeError(error); });
    const track: AudioTrack = { id, uri, title: metadata.title.trim() || source.name.replace(/\.[^.]+$/, '').slice(0,120), artist: metadata.artist, durationMs: metadata.durationMs, waveform: metadata.waveform };
    validateMusic({ track, startMs: 0, endMs: 1000, volume: 1, rights: { basis: 'owner', confirmedAt: 1, version: 1 } });
    await FileSystem.writeAsStringAsync(`${dir}${id}.json`, JSON.stringify(track));
    return track;
  } catch (error) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    await FileSystem.deleteAsync(`${dir}${id}.json`, { idempotent: true }).catch(() => {});
    throw error;
  } finally {
    // Only the document picker's disposable cache copy, never Files/Photos originals.
    if (FileSystem.cacheDirectory && source.uri.startsWith(FileSystem.cacheDirectory)) await FileSystem.deleteAsync(source.uri, { idempotent: true }).catch(() => {});
  }
}
