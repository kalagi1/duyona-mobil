export const DOCUMENT_MARKER = '__DUYONA_STORY_V2__=';
export function encodeStoryCaption(document, baked = false) {
  const metadata = { v: 2, layers: baked ? [] : document.layers, muted: document.media?.muted || false,
    trimStartMs: document.media?.trimStartMs || 0, trimEndMs: document.media?.trimEndMs || 0 };
  const caption = `${document.caption || ''}\n\n${DOCUMENT_MARKER}${encodeURIComponent(JSON.stringify(metadata))}`;
  if (caption.length > 4000) throw new Error('Bu video için çok fazla katman verisi eklendi. Yazı veya çizimleri azaltıp tekrar dene.');
  return caption;
}
export function readStoryComposition(caption) {
  const index = String(caption || '').indexOf(DOCUMENT_MARKER);
  if (index < 0) return null;
  try {
    const data = JSON.parse(decodeURIComponent(caption.slice(index + DOCUMENT_MARKER.length)));
    if (data.v !== 2) return null;
    return { ...data, caption: caption.slice(0, index).trim(), layers: Array.isArray(data.layers) ? data.layers.filter(l => (l.type === 'text' && typeof l.text === 'string') || (l.type === 'drawing' && Array.isArray(l.points))) : [] };
  } catch { return null; }
}
