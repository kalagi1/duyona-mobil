import * as FileSystem from 'expo-file-system/legacy';
import { checkAbort } from '../export/plan';
import { Platform } from 'react-native';
import apiClient from '../../../app/src/lib/apiClient';
import { API_CONFIG } from '../../../app/src/config/api';
import { capabilities, receipt, uploadReceipt } from './protocol';
import { parseFeed, type FeedGroup } from '../viewer/feed';
import { publicationInteractions } from '../viewer/interactions';
import { localExportUri, saveJob } from './storage';
import { renderExport } from '../export/exporter';
import { renderStill } from '../export/still';
import type { SnapshotControl } from '../export/SnapshotRenderer';
import type { Job, PublishIO } from './publisher';
export type { FeedGroup } from '../viewer/feed';
export const storyFeedKey = (ownerId: number) => ['stories-v1', 'feed', ownerId] as const;
export async function getCapabilities(signal?: AbortSignal) {
  try { return capabilities((await apiClient.get('/stories/publishing-capabilities', { signal })).data); }
  catch (error: any) {
    if ([404, 405, 501].includes(error?.response?.status)) throw new Error('Sunucuda yeni Story paylaşımı henüz açık değil.');
    throw error;
  }
}
export function publishError(error: any): string {
  if (error?.response?.status === 413) return 'Sunucunun yükleme sınırı bu dosya için yetersiz.';
  if (error?.response?.status === 410) return 'Önceki yükleme veya yayın artık kullanılamıyor. Çift paylaşımı önlemek için yeniden yayınlanmadı.';
  if (error?.response?.status === 401 || error?.code === 'AUTH_REQUIRED') return 'Oturumun sona erdi. Yeniden giriş yap.';
  if (error?.response?.data?.message) return String(error.response.data.message);
  if (error?.isAxiosError) return 'Bağlantı kesildi veya sunucu yanıt vermedi. Aynı işlemi tekrar kontrol ederek devam edebilirsin.';
  return error instanceof Error ? error.message : 'Paylaşım tamamlanamadı.';
}
async function lookup(path: string, signal: AbortSignal): Promise<any | null> {
  checkAbort(signal);
  try { return (await apiClient.get(path, { signal })).data; }
  catch (error: any) { if (error?.response?.status === 404) return null; throw error; }
}
async function uploadPart(uri: string, mime: string, name: string, bytes?: number) {
  const local = localExportUri(uri), info = await FileSystem.getInfoAsync(local);
  if (!info.exists || info.isDirectory || info.size < 1 || (bytes !== undefined && info.size !== bytes)) throw new Error('Kaydedilen export dosyası eksik veya değişmiş.');
  return { uri: local, type: mime, name };
}
export function publicationIO(renderer: React.RefObject<SnapshotControl | null>, signal: AbortSignal): PublishIO {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') throw new Error('Story paylaşımı bu platformda desteklenmiyor.');
  return {
    capabilities: () => getCapabilities(signal),
    receipt: async job => {
      const data = await lookup(`/stories/publications/${encodeURIComponent(job.id)}`, signal);
      return data === null ? null : receipt(data, job.ownerId, job.id, job.audience, API_CONFIG.BASE_URL);
    },
    uploaded: async job => {
      const data = await lookup(`/stories/uploads/${encodeURIComponent(job.id)}`, signal);
      return data === null ? null : uploadReceipt(data, job.ownerId, job.id, job.file!.mime, job.file!.bytes);
    },
    upload: async (job, progress) => {
      const file = job.file!, form = new FormData();
      form.append('owner_id', String(job.ownerId)); form.append('client_upload_id', job.id);
      form.append('media', await uploadPart(file.uri, file.mime, file.mime === 'video/mp4' ? 'story.mp4' : 'story.jpg', file.bytes) as any);
      if (file.mime === 'video/mp4') {
        if (!file.coverUri) throw new Error('Video kapağı eksik.');
        form.append('cover', await uploadPart(file.coverUri, 'image/jpeg', 'cover.jpg') as any);
      }
      checkAbort(signal);
      const response = await apiClient.post('/stories/uploads', form, { signal, timeout: 180000, headers: { 'Content-Type': 'multipart/form-data' }, onUploadProgress: event => { if (event.total) progress(Math.min(1, event.loaded / event.total)); } });
      return uploadReceipt(response.data, job.ownerId, job.id, file.mime, file.bytes);
    },
    publish: async (job: Job) => {
      checkAbort(signal);
      const response = await apiClient.post('/stories/publish', { owner_id: job.ownerId, client_publish_id: job.id, upload_id: job.uploadId, sequence_id: job.id, sequence_index: 0, sequence_total: 1, audience: job.audience, reshare_source: job.composition.reshareSource, interactions: publicationInteractions(job.composition), captions: job.composition.captions?.cues.length ? job.composition.captions : undefined }, { signal, timeout: 45000 });
      return receipt(response.data, job.ownerId, job.id, job.audience, API_CONFIG.BASE_URL);
    },
    render: (composition, progress) => (Platform.OS === 'android' ? renderStill : renderExport)(composition, part => {
      if (!renderer.current) throw new Error('Editör görüntüsü hazır değil.');
      return renderer.current.capture(composition, part, signal);
    }, signal, progress),
    save: saveJob,
  };
}
export async function getStoryFeed(signal?: AbortSignal): Promise<FeedGroup[]> {
  const response = await apiClient.get('/stories', { signal });
  return parseFeed(response.data, response.headers.date);
}
