import { Ionicons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { storyRing } from '../viewer/feed';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { useStoryFeed } from '../viewer/useStoryFeed';
import UploadIndicator from '../publish/UploadIndicator';
export default function StoryEntryButton() {
  const feed = useStoryFeed();
  const { refresh } = feed;
  useFocusEffect(useCallback(() => { void refresh().catch(()=>{}); }, [refresh]));
  const own = feed.groups.find(g => g.user.id === feed.ownerId);
  const avatar = resolveMediaUrl(feed.ownerProfile?.profile_image || feed.ownerProfile?.avatar_url || own?.user.profile_image || own?.user.avatar_url);
  return <View style={styles.section}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
    <View style={styles.entry}>
      <Pressable accessibilityRole="button" accessibilityLabel={own ? 'Hikâyelerini görüntüle' : 'Hikâye oluştur'} onPress={() => own ? router.push({ pathname: '/story/viewer', params: { userId: String(feed.ownerId) } }) : router.push('/story')} style={[styles.circle, own && { borderColor: storyRing(own)!, borderWidth: 3 }]}>
        {avatar ? <Image source={{ uri: avatar }} style={styles.avatar} /> : <Ionicons name="person" size={29} color="#B55239" />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Yeni hikâye oluştur" onPress={() => router.push('/story')} style={styles.plus}><Ionicons name="add" size={16} color="white" /></Pressable>
      <Text style={styles.text}>Hikâyen</Text>
      <UploadIndicator />
    </View>
    {feed.automaticGroups.filter(g => g.user.id !== feed.ownerId).map(group => <Pressable key={group.user.id} accessibilityRole="button" accessibilityLabel={`${group.user.username || group.user.name}, ${group.items.some(i => !i.seen) ? 'izlenmemiş hikâyeler' : 'izlenen hikâyeler'}`} onPress={() => router.push({ pathname: '/story/viewer', params: { userId: String(group.user.id) } })} style={styles.entry}>
      <View style={[styles.circle, { borderWidth: 3, borderColor: storyRing(group)! }]}>{group.user.avatar_url || group.user.profile_image ? <Image source={{ uri: resolveMediaUrl(group.user.avatar_url || group.user.profile_image) || undefined }} style={styles.avatar} /> : <Ionicons name="person" size={28} color="#B55239" />}</View>
      <Text numberOfLines={1} style={styles.text}>{group.user.username || group.user.name}</Text>
    </Pressable>)}
    {feed.isError && <Pressable accessibilityRole="button" onPress={() => void feed.refetch()} style={styles.entry}><Ionicons name="refresh" color="#B55239" size={24} /><Text style={styles.text}>Tekrar dene</Text></Pressable>}
  </ScrollView></View>;
}
const styles = StyleSheet.create({ section: { backgroundColor: '#fff', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E8E8EB', marginBottom: 8 }, strip: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 16, gap: 12, alignItems: 'flex-start' }, entry: { width: 82, alignItems: 'center', gap: 6 }, circle: { width: 76, height: 76, borderRadius: 38, padding: 3, borderWidth: 1.5, borderColor: '#DCC4BA', alignItems: 'center', justifyContent: 'center' }, avatar: { width: '100%', height: '100%', borderRadius: 35 }, plus: { position: 'absolute', top: 54, right: 1, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', backgroundColor: '#B55239', alignItems: 'center', justifyContent: 'center' }, text: { color: '#5B443A', fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center', maxWidth: 82 } });
