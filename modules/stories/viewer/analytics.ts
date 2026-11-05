import apiClient from '../../../app/src/lib/apiClient';
export function createStoryVisit(storyId: number) {
  const visitId='xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return (c==='x'?r:(r&3)|8).toString(16);});let view: Promise<boolean> | undefined;const sent=new Set<string>();
  return { async event(kind: 'view'|'forward'|'back'|'exit'|'mention'|'link'|'sticker',target='') {
    if (kind === 'view') {
      view ??= apiClient.post(`/stories/${storyId}/events`, { visit_id: visitId, kind }).then(() => true, () => { view = undefined; return false; });
      return view;
    }
    const key = `${kind}:${target}`;
    if (!view || sent.has(key)) return;
    sent.add(key);
    if (!await view) { sent.delete(key); return; }
    try { await apiClient.post(`/stories/${storyId}/events`, { visit_id: visitId, kind, target }); }
    catch { sent.delete(key); }
  }};
}
