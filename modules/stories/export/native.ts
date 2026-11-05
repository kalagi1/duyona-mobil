import { requireOptionalNativeModule } from 'expo';
import type { ExportedFile } from './contracts';
type Result = Omit<ExportedFile, 'compositionId' | 'revision'> & { coverUri?: string; hasAudio?: boolean; codec?: string; audioCodec?: string };
type ExportNative = { exportAsync: (plan: string) => Promise<Result>; cancel: (id: string) => void; inspectAsync: (uri: string) => Promise<Result>; saveToLibraryAsync: (uri: string) => Promise<string>; addListener: (event: 'progress', listener: (value: { jobId: string; fraction: number }) => void) => { remove: () => void } };
export function exportNative() {
  const native = requireOptionalNativeModule<ExportNative>('StoryMediaExport');
  if (!native) throw new Error('Medya export bu uygulama derlemesinde kullanılamıyor. Güncel iOS development sürümünü yükle.');
  return native;
}
