import { validAnimation } from '../editor/animation';
import { storyDurationMs } from '../audio/model';
import type { Composition } from '../core/composition';
import type { Layer, StickerContent } from '../editor/model';
import { safeLink } from '../editor/tools';
import { isWidget, validWidget } from '../stickers/widgets';
import { validMentions } from '../editor/mentions';
type Content = Exclude<StickerContent, { kind: 'emoji' | 'gif' | 'music' | 'photo' }>;
export type StickerInteraction = Omit<Extract<Layer, { kind: 'sticker' }>, 'content'> & { content: Content };
export type Interaction = StickerInteraction | Extract<Layer, { kind: 'text' }>;
export type InteractionPayload = { version: 1; items: Interaction[] };
export function parseInteractions(value: any): Interaction[] {
  if (value?.version !== 1 || !Array.isArray(value.items) || value.items.length > 32) return [];
  const ids = new Set<string>();
  return value.items.flatMap((item: any): Interaction[] => {
    const t = item?.transform, c = item?.content;
    if (item?.animation !== undefined && !validAnimation(item.animation)) return [];
    const animation = item.animation ? { animation: { ...item.animation } } : {};
    if (item?.kind === 'text') {
      if (typeof item.id !== 'string' || !/^[a-z0-9-]{1,100}$/i.test(item.id) || ids.has(item.id) || !t || ![t.x,t.y,t.scale,t.rotation,item.width,item.fontSize].every(Number.isFinite) || t.x < 0 || t.x > 1 || t.y < 0 || t.y > 1 || t.scale < .25 || t.scale > 5 || Math.abs(t.rotation) > Math.PI + .001 || item.width <= 0 || item.width > 1 || item.fontSize < .025 || item.fontSize > .13 || typeof item.text !== 'string' || !item.text.trim() || item.text.length > 800 || !['system','classic','modern','serif','typewriter','handwritten'].includes(item.fontId) || !['left','center','right'].includes(item.alignment) || !/^#[0-9a-f]{3,8}$/i.test(item.color) || item.background !== null && !/^#[0-9a-f]{3,8}$/i.test(item.background) || !item.mentions?.length || !validMentions(item.text, item.mentions)) return [];
      ids.add(item.id);
      return [{ ...animation, id: item.id, kind: 'text', text: item.text, width: item.width, fontId: item.fontId, fontSize: item.fontSize, alignment: item.alignment, color: item.color, background: item.background, transform: { x: t.x, y: t.y, scale: t.scale, rotation: t.rotation }, mentions: item.mentions.map((m: any) => ({ start: m.start, end: m.end, userId: String(m.userId), username: m.username })) }];
    }
    if (item?.kind !== 'sticker' || typeof item.id !== 'string' || !/^[a-z0-9-]{1,100}$/i.test(item.id) || ids.has(item.id) || !t || ![t.x,t.y,t.scale,t.rotation,item.width,item.height].every(Number.isFinite) || t.x < 0 || t.x > 1 || t.y < 0 || t.y > 1 || t.scale < .25 || t.scale > 5 || Math.abs(t.rotation) > Math.PI + .001 || item.width <= 0 || item.width > 1 || item.height <= 0 || item.height > 1 || typeof c?.label !== 'string' || !c.label.trim() || c.label.length > 160) return [];
    let content: Content;
    if (isWidget(c) && validWidget(c)) content=c;
    else if (c.kind === 'chain' && c.label.length <= 80 && (c.sourceStoryId === undefined || Number.isSafeInteger(Number(c.sourceStoryId)) && Number(c.sourceStoryId) > 0 && c.label === 'Sen de Ekle')) {
      content = { kind: 'chain', label: c.label, ...(c.sourceStoryId === undefined ? {} : { sourceStoryId: Number(c.sourceStoryId) }) };
    }
    else if (c.kind === 'mention' && /^[1-9]\d{0,14}$/.test(c.userId)) content = { kind: 'mention', userId: String(c.userId), label: c.label };
    else if (c.kind === 'location' && typeof c.placeId === 'string' && c.placeId.length <= 100 && Number.isFinite(c.latitude) && Math.abs(c.latitude) <= 90 && Number.isFinite(c.longitude) && Math.abs(c.longitude) <= 180) content = { kind: 'location', placeId: c.placeId, label: c.label, latitude: c.latitude, longitude: c.longitude };
    else if (c.kind === 'link' && typeof c.url === 'string' && c.url.length <= 2048) { try { content = { kind: 'link', url: safeLink(c.url), label: c.label }; } catch { return []; } }
    else return [];
    ids.add(item.id);
    return [{ ...animation, id: item.id, kind: 'sticker', width: item.width, height: item.height, transform: { x: t.x, y: t.y, scale: t.scale, rotation: t.rotation }, content }];
  });
}
export function hasInteractiveStickers(composition: Composition): boolean {
  return composition.layers.some(layer => layer.kind === 'text' ? !!layer.mentions?.length : layer.kind === 'sticker' && (['mention','location','link','chain'].includes(layer.content.kind)||isWidget(layer.content)));
}
export function hasTextMentions(composition: Composition): boolean { return composition.layers.some(layer => layer.kind === 'text' && !!layer.mentions?.length); }
export function publicationInteractions(composition: Composition): InteractionPayload | undefined {
  const candidates = composition.layers.filter(layer => layer.kind === 'text' ? !!layer.mentions?.length : layer.kind === 'sticker' && (['mention','location','link','chain'].includes(layer.content.kind)||isWidget(layer.content)));
  if (!candidates.length) return undefined;
  const items = parseInteractions({ version: 1, items: candidates.map(layer => layer.kind !== 'stroke' && layer.animation
    ? { ...layer, animation: { ...layer.animation, endMs: Math.min(layer.animation.endMs ?? storyDurationMs(composition), storyDurationMs(composition)) } }
    : layer) });
  if (items.length !== candidates.length) throw new Error('Etkileşimli sticker verileri doğrulanamadı.');
  return { version: 1, items };
}
export function interactionTarget(item: Pick<StickerInteraction, 'content'>) {
  const content = item.content;
  if (content.kind === 'mention') return { kind: 'profile' as const, id: content.userId };
  if (content.kind === 'location') return { kind: 'url' as const, url: `https://maps.apple.com/?ll=${content.latitude},${content.longitude}&q=${encodeURIComponent(content.label)}` };
  if(content.kind==='link')return { kind: 'url' as const, url: safeLink(content.url) };
  throw new Error('Bu sticker doğrudan Viewer etkileşimi gerektirir.');
}
