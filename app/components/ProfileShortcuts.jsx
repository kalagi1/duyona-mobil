import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

const SHORTCUTS = [
  { label: 'Oyunlar', icon: 'game-controller', route: '/games', color: '#7957B8' },
  { label: 'Ruh Hali', icon: 'self-improvement', set: 'material', route: '/profile/mood-history', color: '#A34A38' },
  { label: 'Kaydedilenler', icon: 'bookmark-outline', size: 19, route: '/profile/saved-posts', color: '#43806B' },
  { label: 'Yakın', icon: 'star-outline', route: '/profile/close-friends', color: CLOSE_FRIENDS.primary },
];

export default function ProfileShortcuts() {
  const { width, fontScale } = useWindowDimensions();
  const expanded = width < 360 || fontScale > 1.25;
  return (
    <View style={[styles.row, expanded && styles.wrapped]}>
      {SHORTCUTS.map(item => (
        <Pressable
          key={item.route}
          accessibilityRole="button"
          accessibilityLabel={item.label === 'Yakın' ? 'Yakın arkadaşlar' : item.label}
          onPress={() => router.push(item.route)}
          style={({ pressed }) => [
            styles.item,
            expanded && styles.expandedItem,
            
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.icon}>
            {item.set === 'material'
              ? <MaterialIcons name={item.icon} size={24} color={item.color} />
              : <Ionicons name={item.icon} size={item.size || 22} color={item.color} />}
          </View>
          <Text style={[styles.label, item.route === "/profile/close-friends" && { color: CLOSE_FRIENDS.primary }]}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 12, paddingBottom: 14, gap: 4 },
  wrapped: { flexWrap: 'wrap' },
  item: { flex: 1, minWidth: 0, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 4, paddingVertical: 6, borderRadius: 12 },
  expandedItem: { flexBasis: '45%', flexGrow: 1 },
  pressed: { opacity: 0.55, transform: [{ scale: 0.97 }] },
  icon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  label: { color: '#76717A', fontSize: 10.5, lineHeight: 15, fontWeight: '500', textAlign: 'center' },
});
