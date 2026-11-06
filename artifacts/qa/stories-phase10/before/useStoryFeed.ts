import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useFocusEffect } from '../../../app/src/lib/safeNavigation';
import { useProfileQuery } from '../../../app/src/hooks/useAppQueries';
import { getStoryFeed, storyFeedKey } from '../publish/api';
import { activeItem } from './feed';
export function useStoryFeed() {
  const profile = useProfileQuery(), ownerId = Number((profile.data as any)?.id);
  const enabled = Number.isSafeInteger(ownerId) && ownerId > 0;
  const query = useQuery({ queryKey: storyFeedKey(ownerId), queryFn: ({ signal }) => getStoryFeed(signal), enabled, retry: false, staleTime: 0, refetchInterval: 60000 });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const { refetch } = query;
  const refresh = useCallback(() => { setNow(Date.now()); if (enabled) void refetch(); }, [enabled, refetch]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); }); return () => sub.remove(); }, [refresh]);
  const groups = (query.data || []).map(group => ({ ...group, items: group.items.filter(item => activeItem(item, now + group.serverOffsetMs)) })).filter(group => group.items.length);
  return { ...query, groups, ownerId, enabled, ownerProfile: profile.data as { profile_image?: string | null; avatar_url?: string | null } | undefined };
}
