import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { router } from 'expo-router';
import { useStoryFeed } from '../viewer/useStoryFeed';
export default function ProfileStoryAvatar({ userId, children, style, onPress, onLongPress }: { userId: number; children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; onLongPress?: () => void }) {
  const feed = useStoryFeed(), group = feed.groups.find(g => g.user.id === Number(userId));
  return <Pressable accessibilityRole="button" accessibilityLabel={group ? 'Hikâyeleri görüntüle' : 'Profil fotoğrafı'} onPress={() => group ? router.push({ pathname: '/story/viewer', params: { userId: String(userId), scope: 'profile' } }) : onPress?.()} onLongPress={onLongPress || onPress} style={[style, group && { borderWidth: 3, borderColor: group.items.some(i => !i.seen) ? '#B55239' : '#bbb' }]}>{children}</Pressable>;
}
