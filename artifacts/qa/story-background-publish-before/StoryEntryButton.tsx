import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { useStoryFeed } from '../viewer/useStoryFeed';
export default function StoryEntryButton() {
  const feed = useStoryFeed();
  const own = feed.groups.find(g => g.user.id === feed.ownerId);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
    <View style={styles.entry}>
      <Pressable accessibilityRole="button" accessibilityLabel={own ? 'Hikâyelerini görüntüle' : 'Hikâye oluştur'} onPress={() => own ? router.push({ pathname: '/story/viewer', params: { userId: String(feed.ownerId) } }) : router.push('/story')} style={[styles.circle, own && { borderColor: own.items.some(i => !i.seen) ? '#B55239' : '#bbb', borderWidth: 3 }]}>
        {own && (own.user.avatar_url || own.user.profile_image) ? <Image source={{ uri: resolveMediaUrl(own.user.avatar_url || own.user.profile_image) }} style={styles.avatar} /> : <Ionicons name="camera-outline" size={25} color="#B55239" />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Yeni hikâye oluştur" onPress={() => router.push('/story')} style={styles.plus}><Ionicons name="add" size={14} color="white" /></Pressable>
      <Text style={styles.text}>Hikâyen</Text>
    </View>
    {feed.groups.filter(g => g.user.id !== feed.ownerId).map(group => <Pressable key={group.user.id} accessibilityRole="button" accessibilityLabel={`${group.user.username || group.user.name}, ${group.items.some(i => !i.seen) ? 'izlenmemiş hikâyeler' : 'izlenen hikâyeler'}`} onPress={() => router.push({ pathname: '/story/viewer', params: { userId: String(group.user.id) } })} style={styles.entry}>
      <View style={[styles.circle, { borderWidth: 3, borderColor: group.items.some(i => !i.seen) ? '#B55239' : '#bbb' }]}>{group.user.avatar_url || group.user.profile_image ? <Image source={{ uri: resolveMediaUrl(group.user.avatar_url || group.user.profile_image) }} style={styles.avatar} /> : <Ionicons name="person" size={24} color="#B55239" />}</View>
      <Text numberOfLines={1} style={styles.text}>{group.user.username || group.user.name}</Text>
    </Pressable>)}
    {feed.isError && <Pressable accessibilityRole="button" onPress={() => void feed.refetch()} style={styles.entry}><Ionicons name="refresh" color="#B55239" size={24} /><Text style={styles.text}>Tekrar dene</Text></Pressable>}
  </ScrollView>;
}
const styles = StyleSheet.create({ strip: { paddingHorizontal: 18, paddingVertical: 12, gap: 15 }, entry: { width: 67, alignItems: 'center', gap: 6 }, circle: { width: 61, height: 61, borderRadius: 31, padding: 3, borderWidth: 1.5, borderColor: '#DCC4BA', alignItems: 'center', justifyContent: 'center' }, avatar: { width: '100%', height: '100%', borderRadius: 28 }, plus: { position: 'absolute', top: 43, right: 0, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: '#fff', backgroundColor: '#B55239', alignItems: 'center', justifyContent: 'center' }, text: { color: '#5B443A', fontSize: 11, textAlign: 'center', maxWidth: 67 } });
