export const MAX_STORY_SEQUENCE = 10;
export function mergeCurrentDocument(documents, current) {
  if (!current?.media) return documents;
  return documents.map(item => item.id === current.id ? current : item);
}
export function moveStoryDocument(documents, id, offset) {
  const from = documents.findIndex(item => item.id === id), to = from + offset;
  if (from < 0 || to < 0 || to >= documents.length) return documents;
  const next = [...documents];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
export function collectDraftSequence(drafts, selected) {
  return selected.sequenceId ? drafts.filter(item => item.sequenceId === selected.sequenceId).sort((a, b) => (a.sequenceIndex || 0) - (b.sequenceIndex || 0)) : [selected];
}
// Only server-confirmed successes are skipped. An uncertain network error stops the queue.
export async function publishStorySequence({ documents, confirmed, upload, onConfirmed }) {
  for (let index = 0; index < documents.length; index++) {
    const document = documents[index];
    if (confirmed.has(document.id) || document.publication?.status === 'published') continue;
    const result = await upload(document, index);
    confirmed.add(document.id);
    await onConfirmed(document, result, index);
  }
}
export function toggleStorySelection(selected, asset, limit = MAX_STORY_SEQUENCE) {
  if (selected.some(item => item.id === asset.id)) return selected.filter(item => item.id !== asset.id);
  return selected.length < limit ? [...selected, asset] : selected;
}
