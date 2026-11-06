import * as FileSystem from 'expo-file-system/legacy';
import { validateComposition, type Composition } from '../core/composition';
import type { Audience } from './contracts';
import type { Job } from './publisher';
const root = () => { if (!FileSystem.documentDirectory) throw new Error('Cihaz depolaması kullanılamıyor.'); return `${FileSystem.documentDirectory}duyona-stories-v1/publications/`; };
function path(ownerId: number, composition: Composition, audience: Audience) {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0 || !/^[a-z0-9-]+$/.test(composition.id) || !['public','close_friends'].includes(audience)) throw new Error('Geçersiz paylaşım kimliği.');
  return `${root()}${ownerId}-${composition.id}-${composition.revision}-${audience}.json`;
}
export async function saveJob(job: Job) {
  await FileSystem.makeDirectoryAsync(root(), { intermediates: true });
  await FileSystem.writeAsStringAsync(path(job.ownerId, job.composition, job.audience), JSON.stringify(job));
}
export async function getJob(ownerId: number, composition: Composition, audience: Audience): Promise<Job> {
  validateComposition(composition);
  const uri = path(ownerId, composition, audience), info = await FileSystem.getInfoAsync(uri);
  if (info.exists) {
    const job: Job = JSON.parse(await FileSystem.readAsStringAsync(uri));
    if (job.version !== 1 || job.ownerId !== ownerId || job.audience !== audience || job.composition.id !== composition.id || job.composition.revision !== composition.revision || !/^story-[a-z0-9-]+$/.test(job.id)) throw new Error('Kayıtlı paylaşım doğrulanamadı. Güvenlik için yeni istek oluşturulmadı.');
    validateComposition(job.composition);
    // The capture store rebases local media URIs after an iOS reinstall.
    return { ...job, composition };
  }
  // Concurrent taps/restarts for one revision must resolve to the same server key.
  const id = `story-${ownerId}-${composition.id}-r${composition.revision}-${audience.replace('_', '-')}`;
  if (id.length > 100) throw new Error('Paylaşım kimliği çok uzun.');
  const job: Job = { version: 1, id, ownerId, audience, composition };
  await saveJob(job); return job;
}
export function localExportUri(uri: string): string {
  const match = uri.match(/\/duyona-stories-v1\/exports\/([a-f0-9-]+\.(?:jpg|mp4|cover\.jpg))$/i);
  if (!uri.startsWith('file:///') || !match || !FileSystem.documentDirectory) throw new Error('Paylaşılacak export dosyası doğrulanamadı.');
  return `${FileSystem.documentDirectory}duyona-stories-v1/exports/${match[1]}`;
}
