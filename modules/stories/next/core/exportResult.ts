import type { StoryDocument, StoryExportResult } from './types';

/** Structural gate only; file existence/decoding belongs to the native adapter. */
export function isCurrentExport(result: StoryExportResult, document: StoryDocument): boolean {
  if (result.documentId !== document.id || result.revision !== document.revision || result.status !== 'success') return false;
  const a = result.artifact;
  if (!a || typeof a.uri !== 'string' || !a.uri.trim() || !Number.isSafeInteger(a.bytes) || a.bytes <= 0 || !Number.isSafeInteger(a.width) || a.width <= 0 || !Number.isSafeInteger(a.height) || a.height <= 0) return false;
  return document.media.kind === 'image' ? ['image/jpeg', 'image/png'].includes(a.mime)
    : a.mime === 'video/mp4' && typeof a.coverUri === 'string' && !!a.coverUri.trim() && Number.isFinite(a.durationMs) && a.durationMs! > 0;
}
