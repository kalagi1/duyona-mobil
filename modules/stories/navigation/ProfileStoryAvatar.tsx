import { useRef, type ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useStoryFeed } from '../viewer/useStoryFeed';
import { storyRing } from '../viewer/feed';
export default function ProfileStoryAvatar({ userId, children, style, onPress, onLongPress, disabled = false }: { userId: number; children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void; disabled?: boolean }) {
  const feed = useStoryFeed(), group = !disabled && feed.groups.find(g => g.user.id === Number(userId));
  const until = useRef(0);
  return <Pressable disabled={disabled} accessibilityRole="button" accessibilityLabel={group ? 'Hikâyeleri görüntüle' : 'Profil fotoğrafı'} onPress={event => {
    event.stopPropagation();
    if (Date.now() < until.current) return;
    until.current = Date.now() + 700;
    if (group) router.push({ pathname: '/story/viewer', params: { userId: String(group.user.id), scope: 'profile' } }); else onPress?.();
  }} onLongPress={onLongPress || onPress} style={[style, group && { borderWidth: 3, borderColor: storyRing(group)! }]}>{children}</Pressable>;
}
