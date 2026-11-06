import { STORY_LIFETIME_MS } from '../config';
import { parseInteractions, type Interaction } from './interactions';
export type StoryItem = { id: number; media_type: 'image' | 'video'; created_at: string; expires_at: string; seen: boolean; liked_by_me: boolean; viewers_count: number; close_friends_only: boolean; interactions?: Interaction[] };
export type StoryUser = { id: number; name: string; username: string | null; avatar_url: string | null; profile_image: string | null };
export type FeedGroup = { user: StoryUser; items: StoryItem[]; serverOffsetMs: number };
export function activeItem(item: StoryItem, now: number) {
  const created = Date.parse(item.created_at), expires = Date.parse(item.expires_at);
  return Number.isFinite(now) && created <= now && now < Math.min(expires, created + STORY_LIFETIME_MS);
}
export function parseFeed(value: unknown, serverDate: unknown, fetchedAt = Date.now()): FeedGroup[] {
  if (!Array.isArray(value)) throw new Error('Story listesi okunamadı.');
  const server = typeof serverDate === 'string' ? Date.parse(serverDate) : NaN;
  const serverOffsetMs = Number.isFinite(server) ? server - fetchedAt : 0;
  return value.flatMap(group => {
    if (!Number.isSafeInteger(group?.user?.id) || group.user.id <= 0 || !Array.isArray(group.items)) return [];
    const items: StoryItem[] = group.items.flatMap((item: any) => {
      if (!Number.isSafeInteger(item?.id) || item.id <= 0 || !['image','video'].includes(item.media_type) || !Number.isFinite(Date.parse(item.created_at)) || !Number.isFinite(Date.parse(item.expires_at))) return [];
      const result: StoryItem = { id: item.id, media_type: item.media_type, created_at: item.created_at, expires_at: item.expires_at, seen: item.seen === true, liked_by_me: item.liked_by_me === true, viewers_count: Number(item.viewers_count) || 0, interactions: parseInteractions(item.interactions), close_friends_only: item.close_friends_only === true || item.audience === 'close_friends' };
      return activeItem(result, fetchedAt + serverOffsetMs) ? [result] : [];
    });
    const user: StoryUser = { id: group.user.id, name: String(group.user.name || 'Kullanıcı'), username: group.user.username ? String(group.user.username) : null, avatar_url: group.user.avatar_url || null, profile_image: group.user.profile_image || null };
    return items.length ? [{ user, items, serverOffsetMs }] : [];
  });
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
