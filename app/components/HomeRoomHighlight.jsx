import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import AvatarWithFallback from "./AvatarWithFallback";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import {
  classifyDiscoveryRooms,
  getRoomOwnerAvatar,
  getRoomOwnerName,
  pickRoomId,
  sortUpcomingRooms,
} from "../src/lib/roomDiscovery";
import { useIsFocused } from "../src/lib/safeNavigation";
import { roomsQueryOptions } from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const openRooms = () => router.push("/rooms");

export default function HomeRoomHighlight() {
  const isFocused = useIsFocused();
  const refreshOptions = { enabled: isFocused, refetchInterval: isFocused ? 30000 : false };
  const live = useQuery(roomsQueryOptions({ status: "live", include_counts: 1 }, refreshOptions));
  const all = useQuery(roomsQueryOptions({ include_counts: 1 }, refreshOptions));
  const now = Date.now();
  const { liveRooms, scheduledRooms } = classifyDiscoveryRooms(
    live.isError ? [] : live.data,
    all.isError ? [] : all.data,
    now
  );
  const upcomingRooms = sortUpcomingRooms(scheduledRooms, now)
    .filter(room => new Date(room.scheduled_at).getTime() > now);
  const highlights = new Map();

  function addRoom(room, status, isLive = false) {
    const id = pickRoomId(room);
    if (!id || highlights.has(String(id))) return;
    highlights.set(String(id), {
      title: room.room_title || "Grup Sohbeti",
      owner: getRoomOwnerName(room),
      avatar: resolveMediaUrl(getRoomOwnerAvatar(room)),
      status,
      isLive,
    });
  }

  liveRooms.forEach(room => addRoom(room, "Şimdi canlı", true));
  upcomingRooms.forEach(room => addRoom(
    room,
    new Date(room.scheduled_at).toLocaleString("tr-TR", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    })
  ));

  if (highlights.size === 0) return null;

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Grup sohbetleri</Text>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.track}
      >
        {Array.from(highlights, ([key, { title, owner, avatar, status, isLive }]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${owner}, ${status}`}
            onPress={openRooms}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.cardHeader}>
              <View style={styles.statusRow}>
                {isLive && <View style={styles.liveDot} />}
                <Text style={styles.status} numberOfLines={1}>{status}</Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={PRIMARY} />
            </View>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <View style={styles.ownerRow}>
              <AvatarWithFallback uri={avatar} label={owner} style={styles.avatar} />
              <Text style={styles.owner} numberOfLines={1}>{owner}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingVertical: 8, gap: 8 },
  heading: { paddingHorizontal: 16, fontSize: 14, fontWeight: "700", color: "#352C28" },
  track: { paddingHorizontal: 16, gap: 10 },
  card: {
    width: 208,
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    backgroundColor: "#FBF7F4",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#EFE3DC",
    borderRadius: 14,
  },
  pressed: { opacity: 0.75 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: PRIMARY },
  status: { fontSize: 11, fontWeight: "700", color: PRIMARY, flexShrink: 1 },
  title: { fontSize: 14, fontWeight: "700", color: "#352C28" },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  avatar: { width: 23, height: 23, borderRadius: 12 },
  owner: { fontSize: 12, color: "#6D5750", flex: 1 },
});
