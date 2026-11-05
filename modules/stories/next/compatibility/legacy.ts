/** Read-only discovery. No migration, storage access, or legacy module imports. */
export const LEGACY_STORY_STORAGE = Object.freeze({
  drafts: '@duyona_story_drafts', documents: '@duyona_story_documents_v2', directory: 'story-documents/',
});
export const LEGACY_CAPTION_MARKERS = Object.freeze({
  meta: '__DUYONA_STORY_META__=', document: '__DUYONA_STORY_V2__=',
});
export function inspectLegacyCaption(caption: string) {
  const marker = Object.entries(LEGACY_CAPTION_MARKERS)
    .map(([format, value]) => ({ format, value, index: caption.indexOf(value) }))
    .filter(item => item.index >= 0).sort((a, b) => a.index - b.index)[0];
  if (!marker) return { format: 'plain' as const, caption, metadata: null, valid: true };
  const visible = caption.slice(0, marker.index).trimEnd();
  try {
    const metadata: unknown = JSON.parse(decodeURIComponent(caption.slice(marker.index + marker.value.length)));
    const valid = metadata !== null && typeof metadata === 'object' && !Array.isArray(metadata) &&
      (marker.format !== 'document' || (metadata as Record<string, unknown>).v === 2);
    return { format: marker.format, caption: visible, metadata: valid ? metadata : null, valid };
  } catch { return { format: marker.format, caption: visible, metadata: null, valid: false }; }
}
export function identifyLegacyDraft(value: unknown): 'documents-v2' | 'legacy' | 'unsupported' {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'unsupported';
  const item = value as Record<string, unknown>;
  if (item.version === 2 && item.media && Array.isArray(item.layers)) return 'documents-v2';
  if (item.version === undefined && Array.isArray(item.assets)) return 'legacy';
  return 'unsupported';
}
