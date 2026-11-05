import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import apiClient from '../../../app/src/lib/apiClient';
import { Platform } from 'react-native';
import { exportNative } from '../export/native';
import { mediaSource } from './api';
import type { StoryItem } from './feed';
export async function saveOwnStory(ownerId: number, authorId: number, item: StoryItem, progress: (value: number) => void) {
  if (ownerId !== authorId || Platform.OS !== 'ios' || !FileSystem.documentDirectory) throw new Error('Bu hikâye bu cihazda kaydedilemiyor.');
  const { data: profile } = await apiClient.get('/profile');
  if (Number(profile?.id) !== ownerId) throw new Error('Hesap değişti.');
  const source = await mediaSource(item.id);
  const root = FileSystem.documentDirectory + 'duyona-stories-v1/exports/';
  await FileSystem.makeDirectoryAsync(root, { intermediates: true });
  const uri = `${root}${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}.${item.media_type === 'video' ? 'mp4' : 'jpg'}`;
  const download = FileSystem.createDownloadResumable(source.uri, uri, { headers: source.headers }, event => { if (event.totalBytesExpectedToWrite > 0) progress(Math.min(1, event.totalBytesWritten / event.totalBytesExpectedToWrite)); });
  const result = await download.downloadAsync();
  if (result?.status !== 200) throw new Error('Hikâye indirilemedi. Oturumunu ve bağlantını kontrol et.');
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || info.isDirectory || info.size < 1 || info.size > 30 * 1024 * 1024) throw new Error('İndirilen medya doğrulanamadı.');
  // Reuse Phase 06 native decoding and add-only Photos permission, not screenshots.
  const native = exportNative();
  try { await native.inspectAsync(uri); }
  catch (error) {
    if (item.media_type === 'video') throw error;
    const context = ImageManipulator.manipulate(uri);
    try {
      const image = await context.renderAsync();
      try { const converted = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 }); await FileSystem.copyAsync({ from: converted.uri, to: uri }); }
      finally { image.release(); }
    } finally { context.release(); }
    await native.inspectAsync(uri);
  }
  const assetId = await native.saveToLibraryAsync(uri);
  if (!assetId) throw new Error('Fotoğraflar kaydı doğrulanamadı.');
  return assetId;
}
