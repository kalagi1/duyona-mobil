import { STORY_LIFETIME_MS } from '../config';
import { activeItem, type FeedGroup } from './feed';

// Schedule only a real expiry boundary, not one render per second per avatar.
export function nextExpiryDelay(groups: readonly FeedGroup[], now: number): number | null {
  let nearest = Infinity;
  for (const group of groups) for (const item of group.items) {
    const expiry = Math.min(Date.parse(item.expires_at), Date.parse(item.created_at) + STORY_LIFETIME_MS) - group.serverOffsetMs;
    if (expiry > now) nearest = Math.min(nearest, expiry);
  }
  return Number.isFinite(nearest) ? Math.min(2147483647, nearest - now + 1) : null;
}
export function visibleGroups(groups: readonly FeedGroup[], now: number): FeedGroup[] {
  return groups.flatMap(group => {
    const items = group.items.filter(item => activeItem(item, now + group.serverOffsetMs));
    return items.length ? [items.length === group.items.length ? group : { ...group, items }] : [];
  });
}
