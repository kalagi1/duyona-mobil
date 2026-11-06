import { View } from 'react-native';
import AvatarWithFallback from '../../../app/components/AvatarWithFallback';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { profileAvatarPath } from '../../../app/src/lib/notificationActor';
import type { StoryUserIdentity } from '../core/user';
import { STORY_UI } from '../config';

export default function StoryUserAvatar({ user, size = 36 }: { user?: StoryUserIdentity | null; size?: number }) {
  const uri = resolveMediaUrl(profileAvatarPath(user) || profileAvatarPath({ avatar_url: user?.avatar }));
  const label = user?.name || user?.username || 'Kullanıcı';
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
    <AvatarWithFallback key={`${user?.id ?? label}:${uri ?? ''}`} uri={uri} label={label} fallback="?" style={{ width: size, height: size, borderRadius: size / 2 }} imageStyle={{ resizeMode: 'cover' }} fallbackStyle={{ backgroundColor: STORY_UI.control }} textStyle={{ color: '#efb19e', fontSize: Math.max(12, Math.round(size * .38)), fontWeight: '600' }} />
  </View>;
}
