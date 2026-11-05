import { useState } from 'react';
import { ScrollView, StyleSheet, View } from "react-native";
import { Alert } from "../../src/lib/feedback/store";
import { MediaButton, compactMediaCount } from './MediaControls';
import RepostAction from '../RepostAction';
import { sharePost } from '../../src/lib/sharePost';

export default function MediaActionRail({ post, currentUserId, onLike, onSave, onComments, onNavigate, media, horizontal = false }) {
  const [busy, setBusy] = useState({});
  const likesHidden = !!post.hide_likes && String(post.user_id || post.user?.id) !== String(currentUserId);
  const run = async (action, callback) => {
    setBusy(value => ({ ...value, [action]: true }));
    try { await callback(post.id); }
    catch { Alert.alert('İşlem tamamlanamadı', 'Lütfen tekrar dene.'); }
    finally { setBusy(value => ({ ...value, [action]: false })); }
  };
  return <ScrollView horizontal={horizontal} showsHorizontalScrollIndicator={false} contentContainerStyle={horizontal && { flexGrow: 1 }}><View style={[styles.rail, horizontal && styles.horizontal]}>
    {onLike && <MediaButton style={styles.action} icon={post.liked_by_me ? 'heart' : 'heart-outline'} label={post.liked_by_me ? 'Beğeniyi geri al' : 'Beğen'} count={likesHidden ? undefined : post.likes_count || 0} active={!!post.liked_by_me} disabled={busy.like} onPress={() => run('like', onLike)} />}
    {![true, 1, '1'].includes(post.comments_closed) && <MediaButton style={styles.action} icon="chatbubble-outline" label="Yorumları aç" count={post.comments_count || 0} onPress={onComments} />}
    <RepostAction onNavigate={onNavigate} post={post} iconSize={24} iconColor="#FFFFFF" formatCount={compactMediaCount} countStyle={styles.count} style={styles.repost} />
    {onSave && <MediaButton style={styles.action} icon={post.saved_by_me ? 'bookmark' : 'bookmark-outline'} label={post.saved_by_me ? 'Kaydı kaldır' : 'Kaydet'} active={!!post.saved_by_me} count={post.saves_count || 0} disabled={busy.save} onPress={() => run('save', onSave)} />}
    <MediaButton style={styles.action} icon="share-outline" label="Medyayı paylaş" onPress={() => sharePost(post, media)} />
  </View></ScrollView>;
}
const styles = StyleSheet.create({
  action: { backgroundColor: 'transparent', flexDirection: 'row', gap: 5 },
  rail: { gap: 6, alignItems: 'center' },
  horizontal: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch', gap: 0 },
  repost: { flexDirection: 'row', minWidth: 44, minHeight: 44, gap: 5, padding: 4, backgroundColor: 'transparent' },
  count: { color: '#FFFFFF', fontSize: 11, marginRight: 0 },
});
