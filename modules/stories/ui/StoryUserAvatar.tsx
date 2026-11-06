import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Image, View } from 'react-native';
import AvatarWithFallback from '../../../app/components/AvatarWithFallback';
import api from '../../../app/src/lib/apiClient';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { profileAvatarPath } from '../../../app/src/lib/notificationActor';
import type { StoryUserIdentity } from '../core/user';
import { STORY_UI } from '../config';

function avatarUris(value: any): string[] {
  return [...new Set(['profile_image', 'avatar_url', 'avatar', 'profile_photo_url', 'profile_photo'].flatMap(key => {
    const raw = profileAvatarPath({ profile_image: value?.[key] });
    const uri = resolveMediaUrl(raw);
    return uri ? [uri] : [];
  }))];
}
export default function StoryUserAvatar({ user, size = 36 }: { user?: StoryUserIdentity | null; size?: number }) {
  const label = user?.name || user?.username || 'Kullanıcı';
  const id = String(user?.id ?? '');
  const lookupId = /^[1-9]\d{0,15}$/.test(id) && Number.isSafeInteger(Number(id)) ? id : '';
  const owner = lookupId || label;
  const [failure, setFailure] = useState<{ owner: string; uris: string[] }>({ owner: '', uris: [] });
  const failed = failure.owner === owner ? failure.uris : [];
  const supplied = avatarUris(user).find(uri => !failed.includes(uri));
  // Older reply APIs omit avatars. Resolve the actual profile only when needed,
  // sharing one cached request per user rather than inventing an image path.
  const profile = useQuery({
    queryKey: ['stories-v1', 'avatar', lookupId],
    enabled: !!lookupId && !supplied,
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!lookupId) throw Error('Kullanıcı kimliği eksik.');
      const { data } = await api.get(`/users/${encodeURIComponent(lookupId)}/profile`, { signal, timeout: 10000 });
      const value = data?.user || data?.data || data;
      if (String(value?.id) !== lookupId) throw Error('Profil kimliği eşleşmiyor.');
      return value;
    },
  });
  const fetched = String(profile.data?.id) === lookupId ? profile.data : undefined;
  const uri = supplied || avatarUris(fetched).find(candidate => !failed.includes(candidate));
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
    <AvatarWithFallback uri={null} label={label} fallback="?" style={{ width: size, height: size, borderRadius: size / 2 }} imageStyle={{ resizeMode: 'cover' }} fallbackStyle={{ backgroundColor: STORY_UI.control }} textStyle={{ color: '#efb19e', fontSize: Math.max(12, Math.round(size * .38)), fontWeight: '600' }} />
    {!!uri && <Image key={`${owner}:${uri}`} source={{ uri }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, borderRadius: size / 2 }} onError={() => setFailure(previous => ({ owner, uris: [...new Set([...(previous.owner === owner ? previous.uris : []), uri])] }))} />}
  </View>;
}
