import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { STORY_BRAND_COLOR } from '../config';
export default function StoryEntryButton() {
  return <Pressable accessibilityRole="button" accessibilityLabel="Hikâyen, yeni çekim" onPress={() => router.push('/story')} style={styles.button}>
    <View style={styles.circle}><Ionicons name="camera-outline" size={25} color={STORY_BRAND_COLOR} /><View style={styles.plus}><Ionicons name="add" size={13} color="white" /></View></View>
    <Text style={styles.text}>Hikâyen</Text>
  </Pressable>;
}
const styles = StyleSheet.create({ button: { alignSelf: 'flex-start', alignItems: 'center', gap: 5, paddingVertical: 12, marginHorizontal: 18 }, circle: { width: 57, height: 57, borderRadius: 29, borderWidth: 1.5, borderColor: '#DCC4BA', alignItems: 'center', justifyContent: 'center' }, plus: { position: 'absolute', right: -2, bottom: -1, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#fff', backgroundColor: STORY_BRAND_COLOR, alignItems: 'center', justifyContent: 'center' }, text: { color: '#5B443A', fontSize: 11 } });
