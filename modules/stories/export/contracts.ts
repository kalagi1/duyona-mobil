import { STORY_CANVAS } from '../config';
import { needsVideoExport, validateComposition, type Composition } from '../core/composition';
export type ExportedFile = Readonly<{
  compositionId: string;
  revision: number;
  uri: string;
  mime: 'image/jpeg' | 'video/mp4';
  width: number;
  height: number;
  bytes: number;
  durationMs: number | null;
}>;
export type ExportProgress = Readonly<{ stage: 'rendering' | 'encoding'; fraction: number }>;
export interface CompositionExporter {
  export(composition: Composition, options: { signal: AbortSignal; onProgress: (value: ExportProgress) => void }): Promise<ExportedFile>;
}
export function validateExport(composition: Composition, file: ExportedFile): void {
  validateComposition(composition);
  if (file.compositionId !== composition.id || file.revision !== composition.revision) throw new Error('Export is stale.');
  if (!file.uri.startsWith('file:///') || !Number.isSafeInteger(file.bytes) || file.bytes <= 0) throw new Error('A nonempty local export file is required.');
  if (file.width !== STORY_CANVAS.width || file.height !== STORY_CANVAS.height) throw new Error('Export dimensions do not match the canvas.');
  const expectedMime = needsVideoExport(composition) ? 'video/mp4' : 'image/jpeg';
  if (file.mime !== expectedMime) throw new Error('Export format does not preserve the composition.');
  if (file.mime === 'video/mp4' ? !Number.isFinite(file.durationMs) || Number(file.durationMs) <= 0 : file.durationMs !== null) {
    throw new Error('Invalid export duration.');
  }
}
// This checks metadata only. The platform exporter MUST stat and decode the real
// output, verify duration/audio, and reject on cancellation before returning it.
// Copying the input file or returning editor JSON is not an export implementation.
