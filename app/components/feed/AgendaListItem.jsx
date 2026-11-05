import { Ionicons } from "@expo/vector-icons";
import { Animated, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { FEED, feedGeometry } from "../../src/theme/feed";

export default function AgendaListItem({ agenda, onPress }) {
  const { width } = useWindowDimensions();
  return (
    <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} onPress={onPress} style={[styles.row, { paddingHorizontal: feedGeometry(width).inset }]}>
      <View style={styles.icon}><Ionicons name="newspaper-outline" size={22} color={FEED.colors.primary} /></View>
      <View style={styles.body}>
        <Text style={styles.badge}>{agenda.badge || "Gündem"}</Text>
        <Text style={styles.title}>{agenda.title || "Gündem"}</Text>
        {agenda.description ? <Text numberOfLines={2} style={styles.description}>{agenda.description}</Text> : null}
        <View style={styles.footer}>
          <Ionicons name="chatbubbles-outline" size={15} color="#8A909C" />
          <Text style={styles.count}>{Number(agenda.post_count || 0)} paylaşım</Text>
          <Ionicons name="arrow-forward" size={18} color={FEED.colors.primary} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

export function AgendaListSkeleton({ animatedStyle }) {
  const { width } = useWindowDimensions();
  return <View accessible accessibilityLabel="Gündemler yükleniyor" accessibilityState={{ busy: true }}>
    {[0, 1, 2, 3].map(key => <View key={key} style={[styles.row, { paddingHorizontal: feedGeometry(width).inset }]}>
      <Animated.View style={[styles.placeholder, styles.icon, animatedStyle]} />
      <Animated.View style={[styles.body, styles.placeholderBody, animatedStyle]}>
        <View style={[styles.placeholder, { width: "28%", height: 10 }]} />
        <View style={[styles.placeholder, { width: "82%", height: 16 }]} />
        <View style={[styles.placeholder, { width: "94%", height: 12 }]} />
        <View style={[styles.placeholder, { width: "38%", height: 10 }]} />
      </Animated.View>
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  row: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", flexDirection: "row", alignItems: "flex-start", gap: FEED.avatarGap, paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E5E7EB", backgroundColor: "#FFFFFF" },
  icon: { width: FEED.avatar, height: FEED.avatar, borderRadius: FEED.avatar / 2, backgroundColor: "#F8EDE8", alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0 },
  badge: { color: FEED.colors.primary, fontSize: 11, lineHeight: 16, fontWeight: "600", marginBottom: 4 },
  title: { color: "#202531", fontSize: 16, fontWeight: "700", lineHeight: 23 },
  description: { marginTop: 6, fontSize: 13, lineHeight: 20, color: "#7A8190" },
  footer: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  count: { flex: 1, fontSize: 12, color: "#8A909C" },
  placeholder: { backgroundColor: "#E9EDF3", borderRadius: 5 },
  placeholderBody: { gap: 12 },
});
