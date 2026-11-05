import * as FileSystem from 'expo-file-system/legacy';
import { decodeBase64, gifMetadata, giphyMediaUrl } from './gif';
import type { StickerContent } from '../editor/model';
export async function storeGif(sessionId: string, providerId: string, source: string): Promise<{ content: StickerContent; aspect: number }> {
  if (!/^[a-z0-9-]+$/.test(sessionId) || !providerId.trim() || !FileSystem.documentDirectory) throw new Error('GIF kaydedilemedi.');
  const dir = `${FileSystem.documentDirectory}duyona-stories-v1/captures/${sessionId}/stickers/`;
  const session = await FileSystem.getInfoAsync(`${FileSystem.documentDirectory}duyona-stories-v1/captures/${sessionId}/session.json`);
  if (!session.exists) throw new Error('Çekim bulunamadı.');
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const uri = `${dir}${Date.now()}-${Math.random().toString(36).slice(2)}.gif`;
  const task = FileSystem.createDownloadResumable(giphyMediaUrl(source), uri, {}, progress => { if (progress.totalBytesWritten > 20000000 || progress.totalBytesExpectedToWrite > 20000000) void task.cancelAsync(); });
  const timer = setTimeout(() => { void task.cancelAsync(); }, 30000);
  try {
    const result = await task.downloadAsync();
    if (!result || result.status !== 200) throw new Error('GIF indirilemedi. Tekrar dene.');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || info.isDirectory || !info.size || info.size > 20000000) throw new Error('GIF dosyası desteklenmiyor.');
    const bytes = decodeBase64(await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 }));
    const metadata = gifMetadata(bytes);
    return { content: { kind: 'gif', providerId: `giphy:${providerId}`, localUri: uri, durationMs: metadata.durationMs }, aspect: metadata.width / metadata.height };
  } catch (error) { await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}); throw error; }
  finally { clearTimeout(timer); }
}
