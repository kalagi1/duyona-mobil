import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Image } from 'react-native';
import AvatarWithFallback from './AvatarWithFallback';
import apiClient from '../src/lib/apiClient';
import { resolveMediaUrl } from '../src/lib/mediaUrl';
import { profileAvatarPath } from '../src/lib/notificationActor';

export default function NotificationAvatar({ actor, fallback, style, fallbackStyle, textStyle }) {
  const [failedUri, setFailedUri] = useState(null);
  const suppliedUri = resolveMediaUrl(actor.avatar);
  // Older notifications contain only an actor ID. Share one cached lookup per person.
  const { data: profile } = useQuery({
    queryKey: ['notification-actor', actor.id],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get(`/users/${encodeURIComponent(actor.id)}/profile`, { signal });
      return data?.user || data?.data || data;
    },
    enabled: Boolean(actor.id) && (!suppliedUri || failedUri === suppliedUri),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const uri = resolveMediaUrl(profileAvatarPath(profile)) || suppliedUri;
  if (uri && uri !== failedUri) {
    return <Image source={{ uri }} style={style} onError={() => setFailedUri(uri)} />;
  }
  return <AvatarWithFallback label={profile?.name || actor.name} fallback={fallback}
    style={style} fallbackStyle={fallbackStyle} textStyle={textStyle} />;
}
