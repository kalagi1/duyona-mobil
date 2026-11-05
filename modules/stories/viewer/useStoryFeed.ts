import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useProfileQuery, useUserBlocksQuery } from '../../../app/src/hooks/useAppQueries';
import { getBlockedUserIdSet } from '../../../app/src/lib/blockedUsers';
import { getStoryFeed, storyFeedKey } from '../publish/api';
import { nextExpiryDelay, visibleGroups } from './lifetime';
import { normalizeGroups } from './feed';
function useSharedFeed(ready: boolean) {
  const client = useQueryClient();
  const profile = useProfileQuery({ enabled: false, placeholderData: undefined }), ownerId = Number((profile.data as any)?.id);
  const blocked = useUserBlocksQuery({ enabled: false, placeholderData: undefined });
  const enabled = ready && Number.isSafeInteger(ownerId) && ownerId > 0;
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  // Exactly one network observer/timer for home, every profile avatar and Viewer.
  const query = useQuery({ queryKey: storyFeedKey(ownerId), queryFn: ({ signal }) => getStoryFeed(signal), enabled, retry: false, staleTime: 15000, refetchInterval: foreground ? 60000 : false });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled || !foreground) return;
    const delay = nextExpiryDelay(query.data || [], Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [query.data, now, enabled, foreground]);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    setNow(Date.now());
    // Coalesce simultaneous screen focuses and don't refetch a fresh result.
    await client.fetchQuery({ queryKey: storyFeedKey(ownerId), queryFn: ({ signal }) => getStoryFeed(signal), staleTime: 15000 });
  }, [client, enabled, ownerId]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state === 'active') void refresh().catch(()=>{}); }); return () => sub.remove(); }, [refresh]);
  useEffect(() => client.getQueryCache().subscribe(event => {
    const key = event.query.queryKey[0];
    if (event.type === 'updated' && event.action.type === 'success' && ['user-blocks','close-friends'].includes(String(key)) && enabled) void client.invalidateQueries({queryKey:storyFeedKey(ownerId)}).catch(()=>{});
  }), [client, enabled, ownerId]);
  const groups = useMemo(() => {
    const denied = getBlockedUserIdSet(Array.isArray(blocked.data) ? blocked.data : []);
    return normalizeGroups(visibleGroups(query.data || [], Math.max(now, query.dataUpdatedAt || 0)).filter(group=>group.user.id===ownerId||!denied.has(String(group.user.id))));
  }, [query.data, query.dataUpdatedAt, now, blocked.data, ownerId]);
  return { ...query, groups, automaticGroups: groups.filter(group=>!group.muted), ownerId, enabled, refresh, ownerProfile: profile.data as { profile_image?: string | null; avatar_url?: string | null } | undefined };
}
const Context = createContext<ReturnType<typeof useSharedFeed> | null>(null);
export function StoryFeedProvider({ children, ready }: { children: ReactNode; ready: boolean }) {
  const value = useSharedFeed(ready);
  return createElement(Context.Provider, { value }, children);
}
export function useStoryFeed() {
  const value = useContext(Context);
  if (!value) throw new Error('Story veri kaynağı hazır değil.');
  return value;
}
