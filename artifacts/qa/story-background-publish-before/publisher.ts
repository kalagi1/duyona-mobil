import type { Composition } from '../core/composition';
import type { StoryExport } from '../export/exporter';
import type { PublishedStory } from '../viewer/model';
import { checkAbort } from '../export/plan';
import { validatePublication, type Audience } from './contracts';
import type { Capabilities } from './protocol';
export type Job = { version: 1; id: string; ownerId: number; audience: Audience; composition: Composition; file?: StoryExport; uploadId?: number; publishing?: boolean; story?: PublishedStory };
export type PublishProgress = { stage: 'rendering' | 'uploading' | 'confirming'; fraction: number };
export type PublishIO = {
  capabilities: () => Promise<Capabilities>;
  receipt: (job: Job) => Promise<PublishedStory | null>;
  uploaded: (job: Job) => Promise<number | null>;
  upload: (job: Job, progress: (fraction: number) => void) => Promise<number>;
  publish: (job: Job) => Promise<PublishedStory>;
  render: (composition: Composition, progress: (fraction: number) => void) => Promise<StoryExport>;
  save: (job: Job) => Promise<void>;
};
// Persist each identity BEFORE any network mutation. Ambiguous POST failures
// leave the same job intact; the next attempt reconciles receipts first.
export async function publishJob(initial: Job, io: PublishIO, signal: AbortSignal, progress: (value: PublishProgress) => void): Promise<Job> {
  let job = { ...initial };
  checkAbort(signal);
  const caps = await io.capabilities();
  if (caps.ownerId !== job.ownerId) throw new Error('Hesap değişti. Paylaşım önceki hesabın adına sürdürülemez.');
  if (!caps.audiences.includes(job.audience)) throw new Error('Bu hedef kitle sunucuda desteklenmiyor.');
  progress({ stage: 'confirming', fraction: 0 });
  const known = await io.receipt(job);
  if (known) { job = { ...job, story: known }; await io.save(job); return job; }
  if (job.story) throw new Error('Önceki yayın artık sunucuda bulunmuyor. Aynı işlem yeniden yayınlanmadı.');
  checkAbort(signal);
  if (!job.file) {
    progress({ stage: 'rendering', fraction: 0 });
    job.file = await io.render(job.composition, fraction => progress({ stage: 'rendering', fraction }));
    await io.save(job);
  }
  validatePublication({ requestId: job.id, composition: job.composition, file: job.file, audience: job.audience });
  if (job.file.bytes > caps.maxBytes || (job.file.mime === 'video/mp4' && !caps.video)) throw new Error(job.file.bytes > caps.maxBytes ? 'Dosya sunucunun boyut sınırını aşıyor.' : 'Sunucuda video paylaşımı henüz hazır değil.');
  // GET may return 404 only when absent; network/auth/410 errors must propagate.
  const uploaded = await io.uploaded(job);
  checkAbort(signal);
  if (uploaded) job.uploadId = uploaded;
  else {
    if (job.uploadId || job.publishing) throw new Error('Önceki yükleme doğrulanamadı. Çift paylaşımı önlemek için işlem durduruldu.');
    progress({ stage: 'uploading', fraction: 0 });
    job.uploadId = await io.upload(job, fraction => progress({ stage: 'uploading', fraction }));
  }
  await io.save(job); checkAbort(signal);
  job.publishing = true; await io.save(job); checkAbort(signal);
  progress({ stage: 'confirming', fraction: 1 });
  // If the response is lost, no replacement ID is generated on retry.
  job.story = await io.publish(job);
  await io.save(job);
  return job;
}
