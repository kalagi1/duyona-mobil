import { Text, TouchableOpacity } from 'react-native';

export default function RepostPermissionMenuItem({ post, ownerId, busy, onUpdate, style, textStyle }) {
  if (!ownerId || String(post?.user_id || post?.user?.id) !== String(ownerId)) return null;
  const allowed = ![false, 0, '0'].includes(post?.reposts_allowed);
  const label = allowed ? 'Repost Yapılmasına İzin Verme' : 'Repost Yapılmasına İzin Ver';
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: busy }} disabled={busy} style={style}
    onPress={() => onUpdate(post, { reposts_allowed: !allowed })}>
    <Text style={textStyle}>{label}</Text>
  </TouchableOpacity>;
}
