import type { Composition } from '../core/composition';
import type { StoryExport } from '../export/exporter';
import type { PublishedStory } from '../viewer/model';
import { checkAbort } from '../export/plan';
import { validatePublication, type Audience } from './contracts';
import type { Capabilities } from './protocol';
import { hasWidgets } from '../stickers/widgets';
import { publicationInteractions, hasTextMentions } from '../viewer/interactions';
export type Job = { version: 1; id: string; ownerId: number; audience: Audience; composition: Composition; file?: StoryExport; uploadId?: number; publishing?: boolean; story?: PublishedStory; queue?: { width: number; height: number; status: 'pending' | 'error' | 'cancelled'; message?: string; attempts?: number; nextAttemptAt?: number; createdAt?: number } };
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
  if(job.queue?.status==='cancelled')throw new Error('Bu paylaşım iptal edilmiş. Taslağın korunuyor.');
  const caps = await io.capabilities();
  checkAbort(signal);
  if (caps.ownerId !== job.ownerId) throw new Error('Hesap değişti. Paylaşım önceki hesabın adına sürdürülemez.');
  if (!caps.audiences.includes(job.audience)) throw new Error('Bu hedef kitle sunucuda desteklenmiyor.');
  progress({ stage: 'confirming', fraction: 0 });
  const known = await io.receipt(job);
  if (known) { job = { ...job, story: known }; await io.save(job); return job; }
  checkAbort(signal);
  if(job.queue?.createdAt&&Date.now()-job.queue.createdAt>24*60*60*1000)throw new Error('Bekleyen paylaşımın süresi doldu. Taslaktan yeniden paylaşabilirsin.');
  if (job.composition.reshareSource && !caps.resharing) throw new Error('Kaynak paylaşımı için backend güncellemesi gerekli.');
  if(hasWidgets(job.composition.layers)&&!caps.widgets)throw new Error('Anket, soru, kaydırıcı ve geri sayım paylaşımı için backend güncellemesi gerekli.');
  if (job.composition.layers.some(layer => layer.kind === 'sticker' && layer.content.kind === 'chain') && !caps.chains) throw new Error('Sen de Ekle paylaşımı için backend güncellemesi gerekli.');
  if (job.composition.captions?.cues.length && !caps.captions) throw new Error('Altyazı paylaşımı için backend güncellemesi gerekli.');
  if (hasTextMentions(job.composition) && !caps.textMentions) throw new Error('Metin içi etiket paylaşımı için backend güncellemesi gerekli.');
  if (publicationInteractions(job.composition) && !caps.interactions) throw new Error('Sunucu etkileşimli sticker paylaşımını henüz desteklemiyor. Backend güncellemesi gerekli.');
  if (publicationInteractions(job.composition)?.items.some(item => item.animation) && !caps.layerAnimations) throw new Error('Etkileşimli katman animasyonu için backend güncellemesi gerekli.');
  if (job.story) throw new Error('Önceki yayın artık sunucuda bulunmuyor. Aynı işlem yeniden yayınlanmadı.');
  checkAbort(signal);
  if (!job.file) {
    progress({ stage: 'rendering', fraction: 0 });
    job.file = await io.render(job.composition, fraction => progress({ stage: 'rendering', fraction }));
    await io.save(job); checkAbort(signal);
  }
  validatePublication({ requestId: job.id, composition: job.composition, file: job.file, audience: job.audience });
  if (job.file.bytes > caps.maxBytes || (job.file.mime === 'video/mp4' && !caps.video)) throw new Error(job.file.bytes > caps.maxBytes ? 'Dosya sunucunun boyut sınırını aşıyor.' : 'Sunucuda video paylaşımı henüz hazır değil.');
  // GET may return 404 only when absent; network/auth/410 errors must propagate.
  checkAbort(signal);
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
