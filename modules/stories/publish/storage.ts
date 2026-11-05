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
    if(job.queue?.status==='cancelled')throw new Error('Bu paylaşım iptal edilmiş. Yeni paylaşım için taslağı düzenle.');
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

// Only jobs explicitly handed to the background queue are resumed. Older
// editor attempts remain untouched, and published receipts are never replayed.
export async function queuedJobs(ownerId: number,onCorrupt?:()=>void): Promise<Job[]> {
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return [];
  if (!(await FileSystem.getInfoAsync(root())).exists) return [];
  const jobs: Job[] = [];
  for (const name of await FileSystem.readDirectoryAsync(root())) {
    if (!name.startsWith(`${ownerId}-`) || !name.endsWith('.json')) continue;
    try {
    const job: Job = JSON.parse(await FileSystem.readAsStringAsync(`${root()}${name}`));
    if (!job.queue || job.story || job.queue.status==='cancelled') continue;
    validateComposition(job.composition);
    if (job.version !== 1 || job.ownerId !== ownerId || !/^story-[a-z0-9-]+$/.test(job.id) || path(ownerId, job.composition, job.audience) !== `${root()}${name}` || !['pending','error'].includes(job.queue.status) || ![job.queue.width,job.queue.height].every(n => Number.isFinite(n) && n > 0 && n <= 5000)) throw new Error('Bekleyen paylaşım okunamadı.');
    if(job.queue.attempts!==undefined&&(!Number.isInteger(job.queue.attempts)||job.queue.attempts<0||job.queue.attempts>1000)||job.queue.nextAttemptAt!==undefined&&(!Number.isFinite(job.queue.nextAttemptAt)||job.queue.nextAttemptAt<0)||job.queue.createdAt!==undefined&&(!Number.isFinite(job.queue.createdAt)||job.queue.createdAt<=0))throw new Error('Bekleyen paylaşım tekrar bilgisi geçersiz.');
    jobs.push(job);
    }catch(error){if(!onCorrupt)throw error;onCorrupt();}
  }
  return jobs.sort((a,b)=>(a.queue?.createdAt||0)-(b.queue?.createdAt||0));
}

// Only confirmed publication exports can be removed. Source captures, music,
// cutouts, draft manifests and failed-job media are never cleanup candidates.
export async function cleanupPublishedExport(job:Job):Promise<void>{
 if(!job.story||!job.file)return;
 const candidates=[job.file.uri,...(job.file.coverUri?[job.file.coverUri]:[])].map(localExportUri);
 const referenced=new Set<string>();
 for(const name of await FileSystem.readDirectoryAsync(root())){
  if(!name.endsWith('.json'))continue;
  const other:Job=JSON.parse(await FileSystem.readAsStringAsync(root()+name));
  if(other.id===job.id||other.story||!other.file)continue;
  referenced.add(localExportUri(other.file.uri));if(other.file.coverUri)referenced.add(localExportUri(other.file.coverUri));
 }
 for(const uri of candidates)if(!referenced.has(uri))await FileSystem.deleteAsync(uri,{idempotent:true});
}

export async function cleanupCompletedJobs(ownerId:number){
 if(!Number.isSafeInteger(ownerId)||ownerId<=0||!(await FileSystem.getInfoAsync(root())).exists)return;
 for(const name of await FileSystem.readDirectoryAsync(root())){
  if(!name.startsWith(`${ownerId}-`)||!name.endsWith('.json'))continue;
  try{const job:Job=JSON.parse(await FileSystem.readAsStringAsync(root()+name));if(job.ownerId===ownerId&&job.story&&path(ownerId,job.composition,job.audience)===root()+name)await cleanupPublishedExport(job);}catch{ /* Preserve unreadable files and retry cleanup on the next launch. */ }
 }
}
