import * as FileSystem from 'expo-file-system/legacy';
import { releaseCapture } from 'react-native-view-shot';
import type { Composition } from '../core/composition';
import { validateExport, type ExportedFile } from './contracts';
import { checkAbort, exportPlan, type SnapshotPart } from './plan';
import { exportNative, nativeError } from './native';
export type StoryExport = ExportedFile & { coverUri?: string; hasAudio?: boolean };
export async function renderExport(composition: Composition, capture: (part: SnapshotPart) => Promise<string>, signal: AbortSignal, progress: (fraction: number) => void): Promise<StoryExport> {
  checkAbort(signal);
  const native = exportNative(), { parts, ...plan } = exportPlan(composition), jobId = `export-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  if ('coverTimeMs' in plan && native.clipEditingVersion !== 1) throw new Error('Kapak seçimi için güncel iOS derlemesi gerekli.');
  if ((composition.music || composition.originalVolume !== undefined && composition.originalVolume !== 1) && native.audioVersion !== 1) throw new Error('Müzik ve ses düzenleme için güncel iOS uygulama derlemesini yükle.');
  if (composition.captions?.burnIn && native.captionsVersion !== 1)throw new Error('Altyazı export için güncel iOS derlemesi gerekli.');
  if (parts.some(part => part.animation) && native.layerAnimationVersion !== 1) throw new Error('Katman animasyonları için güncel iOS derlemesi gerekli.');
  const temporary: string[] = [], layers = [];
  const subscription = native.addListener('progress', event => { if (event.jobId === jobId) { if (signal.aborted) native.cancel(jobId); else progress(.2 + event.fraction * .8); } });
  const cancel = () => native.cancel(jobId);
  signal.addEventListener('abort', cancel);
  let output: StoryExport | null = null;
  try {
    for (const [index, part] of parts.entries()) {
      checkAbort(signal);
      if (part.kind === 'snapshot') { const uri = await capture(part.snapshot); temporary.push(uri);
        // iOS view-shot returns an absolute path; its releaseCapture also needs
        // that original path. The encoder contract requires a file:// URL.
        const localUri = uri.startsWith('/') ? `file://${uri.split('/').map(encodeURIComponent).join('/')}` : uri;
        layers.push({ kind: 'image', uri: localUri, startMs:part.startMs, endMs:part.endMs, animation: part.animation }); }
      else layers.push(part);
      progress(.2 * (index + 1) / parts.length);
    }
    checkAbort(signal);
    const result = await native.exportAsync(JSON.stringify({ ...plan, jobId, layers })).catch(error => { throw nativeError(error); });
    output = { ...result, compositionId: composition.id, revision: composition.revision };
    checkAbort(signal); validateExport(composition, output);
    if (output.bytes > plan.maxBytes) throw new Error('Çıktı 30 MB sınırını aşıyor.');
    await FileSystem.writeAsStringAsync(`${output.uri}.json`, JSON.stringify({ composition, output }));
    checkAbort(signal);
    return output;
  } catch (error) {
    if (output) for (const uri of [output.uri, output.coverUri, `${output.uri}.json`]) if (uri) await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    throw error;
  } finally { subscription.remove(); signal.removeEventListener('abort', cancel); temporary.forEach(uri => releaseCapture(uri)); }
}
