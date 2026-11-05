import { validateCaptions } from '../captions/model';
import { STORY_LIFETIME_MS } from '../config';
import { parseInteractions, type Interaction } from './interactions';
export type StoryItem = { captions?: import('../captions/model').Captions|null; id: number; media_type: 'image' | 'video'; created_at: string; expires_at: string; seen: boolean; liked_by_me: boolean; viewers_count: number; close_friends_only: boolean; replies_allowed?: boolean; can_reshare?: boolean; resharing_allowed?: boolean; has_reshare_source?: boolean; interactions?: Interaction[] };
export type StoryUser = { id: number; name: string; username: string | null; avatar_url: string | null; profile_image: string | null };
export type FeedGroup = { user: StoryUser; items: StoryItem[]; muted?: boolean; serverOffsetMs: number };
export function activeItem(item: StoryItem, now: number) {
  const created = Date.parse(item.created_at), expires = Date.parse(item.expires_at);
  return Number.isFinite(now) && created <= now && now < Math.min(expires, created + STORY_LIFETIME_MS);
}
export function parseFeed(value: unknown, serverDate: unknown, fetchedAt = Date.now()): FeedGroup[] {
  if (!Array.isArray(value)) throw new Error('Story listesi okunamadı.');
  const server = typeof serverDate === 'string' ? Date.parse(serverDate) : NaN;
  const serverOffsetMs = Number.isFinite(server) ? server - fetchedAt : 0;
  const parsed: FeedGroup[] = value.flatMap(group => {
    if (!Number.isSafeInteger(group?.user?.id) || group.user.id <= 0 || !Array.isArray(group.items)) return [];
    const items: StoryItem[] = group.items.flatMap((item: any) => {
      if (!Number.isSafeInteger(item?.id) || item.id <= 0 || !['image','video'].includes(item.media_type) || !Number.isFinite(Date.parse(item.created_at)) || !Number.isFinite(Date.parse(item.expires_at))) return [];
      const result: StoryItem = { id: item.id, media_type: item.media_type, created_at: item.created_at, expires_at: item.expires_at, seen: item.seen === true, ...(item.can_reshare === true ? { can_reshare: true } : {}), ...(typeof item.resharing_allowed === 'boolean' ? { resharing_allowed: item.resharing_allowed } : {}), ...(item.has_reshare_source === true ? { has_reshare_source: true } : {}), replies_allowed: item.replies_allowed !== false, liked_by_me: item.liked_by_me === true, viewers_count: Number(item.viewers_count) || 0, interactions: parseInteractions(item.interactions), close_friends_only: item.close_friends_only === true || [item.audience,item.visibility,item.privacy].includes('close_friends') };
      if (item.media_type === 'video' && item.captions) {
        try { validateCaptions(item.captions, 60001); result.captions = item.captions; }
        catch { /* Malformed captions do not block the Story itself. */ }
      }
      return activeItem(result, fetchedAt + serverOffsetMs) ? [result] : [];
    });
    const user: StoryUser = { id: group.user.id, name: String(group.user.name || 'Kullanıcı'), username: group.user.username ? String(group.user.username) : null, avatar_url: group.user.avatar_url || null, profile_image: group.user.profile_image || null };
    return items.length ? [{ user, items, serverOffsetMs, ...(group.muted === true ? {muted:true} : {}) }] : [];
  });
  return normalizeGroups(parsed);
}
// Keep one author and one canonical Story ID, ordered oldest-to-newest within
// an author. Conflicting author ownership fails closed rather than guessing.
export function normalizeGroups(groups: readonly FeedGroup[]): FeedGroup[] {
  const authors = new Map<number, FeedGroup>(), ownership = new Map<number, Set<number>>();
  for (const group of groups) for (const item of group.items) { const ids = ownership.get(item.id) || new Set<number>(); ids.add(group.user.id); ownership.set(item.id, ids); }
  for (const group of groups) {
    const previous = authors.get(group.user.id), items = new Map((previous?.items || []).map(item => [item.id,item]));
    for (const item of group.items) if (ownership.get(item.id)?.size === 1 && !items.has(item.id)) items.set(item.id,item);
    authors.set(group.user.id, { ...group, user: previous?.user || group.user, items: [...items.values()].sort((a,b) => Date.parse(a.created_at)-Date.parse(b.created_at) || a.id-b.id) });
  }
  return [...authors.values()].filter(group => group.items.length).sort((a,b) => Number(a.items.every(item=>item.seen))-Number(b.items.every(item=>item.seen)) || Date.parse(b.items.at(-1)!.created_at)-Date.parse(a.items.at(-1)!.created_at) || a.user.id-b.user.id);
}
export function storyRing(group?: FeedGroup): string | null {
  if (!group?.items.length) return null;
  const unseen=group.items.filter(item=>!item.seen);
  return !unseen.length ? '#BBBBBB' : unseen.some(item=>item.close_friends_only) ? '#16854B' : '#B55239';
}
export function updateStory(groups: FeedGroup[] | undefined, storyId: number, patch: Partial<Pick<StoryItem,'seen'|'liked_by_me'>>): FeedGroup[] | undefined {
  return groups?.map(group=>group.items.some(item=>item.id===storyId) ? {...group,items:group.items.map(item=>item.id===storyId?{...item,...patch}:item)} : group);
}
export type Position = { group: number; item: number };
export function initialPosition(groups: FeedGroup[], userId?: number, storyId?: number): Position | null {
  const group = userId ? groups.findIndex(g => g.user.id === userId) : 0;
  if (group < 0 || !groups[group]) return null;
  const items = groups[group].items;
  const requested = storyId ? items.findIndex(i => i.id === storyId) : -1;
  if (storyId && requested < 0) return null;
  const unseen = items.findIndex(i => !i.seen);
  return { group, item: requested >= 0 ? requested : unseen >= 0 ? unseen : 0 };
}
export function movePosition(groups: FeedGroup[], position: Position, direction: -1 | 1): Position | null {
  const group = groups[position.group]; if (!group) return null;
  const item = position.item + direction;
  if (item >= 0 && item < group.items.length) return { ...position, item };
  const next = position.group + direction;
  if (next < 0) return { group: 0, item: 0 };
  if (!groups[next]) return null;
  return { group: next, item: direction === 1 ? 0 : groups[next].items.length - 1 };
}
export const PHOTO_DURATION_MS = 5000;
export function photoProgress(elapsed: number, delta: number, playing: boolean): number {
  return Math.min(PHOTO_DURATION_MS, Math.max(0, elapsed + (playing ? Math.max(0, Math.min(delta, 250)) : 0)));
}
export function videoProgress(currentTime: number, duration: number): number {
  return Number.isFinite(currentTime) && Number.isFinite(duration) && duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
}
