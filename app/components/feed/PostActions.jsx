import { useFeedStyles, useFeedAppearance } from "../../src/theme/feedAppearance";
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { sharePost } from "../../src/lib/sharePost";
import RepostAction from '../RepostAction';
import { FEED } from '../../src/theme/feed';

function Action({ icon, label, active, onPress, count, color, style }) {
  const styles = useFeedStyles(baseStyles);
  const colors = useFeedAppearance();
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ selected: !!active, disabled: !onPress }} disabled={!onPress}
    onPress={event => { event.stopPropagation(); onPress?.(); }} style={[styles.action, style]}>
    <Ionicons name={icon} size={21} color={active ? color || colors.primary : colors.secondary} />
    {count !== undefined && <Text numberOfLines={1} style={styles.count}>{count}</Text>}
  </TouchableOpacity>;
}
export default function PostActions({ post, likesHidden, commentsClosed, onLikePress, onSavePress, onOpenLikers, onCommentsPress }) {
  const styles = useFeedStyles(baseStyles);
  const colors = useFeedAppearance();
  return <View style={styles.row}>
    <View style={styles.like}>
      <Action style={styles.likeIcon} icon={post.liked_by_me ? 'heart' : 'heart-outline'} label={post.liked_by_me ? 'Beğeniyi geri al' : 'Beğen'} active={post.liked_by_me} color={FEED.colors.liked} onPress={onLikePress ? () => onLikePress(post.id) : undefined} />
      {!likesHidden && <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${post.likes_count || 0} beğeni, beğenenleri göster`}
        disabled={!onOpenLikers} onPress={event => { event.stopPropagation(); onOpenLikers?.(post); }} style={styles.countButton}>
        <Text numberOfLines={1} style={styles.count}>{post.likes_count || 0}</Text>
      </TouchableOpacity>}
    </View>
    {!commentsClosed && <Action icon="chatbubble-outline" label={`${post.comments_count || 0} yorum, yorumları aç`} onPress={onCommentsPress} count={post.comments_count || 0} />}
    <RepostAction post={post} iconSize={21} iconColor={colors.secondary} countStyle={styles.count} />
    <Action icon={post.saved_by_me ? 'bookmark' : 'bookmark-outline'} label={post.saved_by_me ? 'Kaydı kaldır' : 'Kaydet'} active={post.saved_by_me} onPress={onSavePress ? () => onSavePress(post.id) : undefined} count={post.saves_count || 0} />
    <Action icon="share-outline" label="Gönderiyi paylaş" onPress={() => sharePost(post)} style={styles.share} />
  </View>;
}
const baseStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: FEED.space.xs, gap: FEED.space.xs },
  like: { minWidth: FEED.touch, flexDirection: 'row', alignItems: 'center', gap: FEED.space.xs, flexShrink: 1 },
  action: { minWidth: FEED.touch, minHeight: FEED.touch, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start', gap: FEED.space.xs, flexShrink: 1 },
  likeIcon: { minWidth: 21 },
  share: { justifyContent: 'flex-end' },
  countButton: { minWidth: 12, minHeight: FEED.touch, justifyContent: 'center', flexShrink: 1 },
  count: { fontSize: FEED.text.count, color: FEED.colors.secondary, fontVariant: ['tabular-nums'], flexShrink: 1 },
});
