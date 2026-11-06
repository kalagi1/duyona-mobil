import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useFocusEffect } from '../../../app/src/lib/safeNavigation';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { getStoryFeed, storyFeedKey } from '../publish/api';
import { nextExpiryDelay, visibleGroups } from './lifetime';
export function useStoryFeed() {
  const profile = useProfileQuery(), ownerId = Number((profile.data as any)?.id);
  const enabled = Number.isSafeInteger(ownerId) && ownerId > 0;
  const [focused, setFocused] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const query = useQuery({ queryKey: storyFeedKey(ownerId), queryFn: ({ signal }) => getStoryFeed(signal), enabled, retry: false, staleTime: 15000, refetchInterval: focused && foreground ? 60000 : false });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!focused || !foreground) return;
    const delay = nextExpiryDelay(query.data || [], Date.now());
    if (delay === null) return;
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [query.data, now, focused, foreground]);
  const { refetch } = query;
  const refresh = useCallback(() => { setNow(Date.now()); if (enabled) void refetch({ cancelRefetch: false }); }, [enabled, refetch]);
  useFocusEffect(useCallback(() => { setFocused(true); refresh(); return () => setFocused(false); }, [refresh]));
  useEffect(() => { const sub = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state === 'active' && focused) refresh(); }); return () => sub.remove(); }, [refresh, focused]);
  const groups = useMemo(() => visibleGroups(query.data || [], Math.max(now, query.dataUpdatedAt || 0)), [query.data, query.dataUpdatedAt, now]);
  return { ...query, groups, ownerId, enabled, ownerProfile: profile.data as { profile_image?: string | null; avatar_url?: string | null } | undefined };
}
