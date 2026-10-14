import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { API_CONFIG } from "../src/config/api";

export default function RoomCard({ room, onPress }) {
  const hostImageUri = room?.user?.profile_image
    ? API_CONFIG.FRONT_URL + room.user.profile_image
    : null;
  const hostName = room?.creator_name || room?.user?.name || "Psikolog";
  const listeners = room?.participant_count ?? 0;
  const capacity = room?.max_participants ?? 20;
  const roomImage = room?.room_cover || room?.cover_image || null;
  const tags = Array.isArray(room?.tags)
    ? room.tags.slice(0, 2).map((tag) => `#${tag?.title || "Etiket"}`)
    : ["#Sohbet", "#Destek"];

  return (
    <TouchableOpacity style={styles.card} onPress={onPress}>
      <View style={styles.coverWrap}>
        {roomImage ? (
          <Image source={{ uri: roomImage }} style={styles.coverImage} />
        ) : (
          <View style={styles.coverFallback} />
        )}
        <View style={styles.badges}>
          <View style={styles.livePill}>
            <Text style={styles.liveText}>CANLI</Text>
          </View>
          <View style={styles.listenPill}>
            <Text style={styles.listenText}>{listeners} DİNLEYİCİ</Text>
          </View>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={2}>
          {room?.room_title || "Sohbet Odası"}
        </Text>

        <View style={styles.hostRow}>
          <View style={styles.avatar}>
            {hostImageUri ? (
              <Image style={styles.avatarImage} source={{ uri: hostImageUri }} />
            ) : (
              <Text style={styles.avatarText}>{hostName?.[0] || "D"}</Text>
            )}
          </View>
          <Text style={styles.host} numberOfLines={1}>
            {hostName}
          </Text>
        </View>

        <View style={styles.tagsRow}>
          {tags.map((tag) => (
            <View key={tag} style={styles.tagPill}>
              <Text style={styles.tagText}>{tag}</Text>
            </View>
          ))}
        </View>

        <View style={styles.separator} />

        <View style={styles.bottomRow}>
          <View>
            <Text style={styles.capacityLabel}>KAPASİTE</Text>
            <Text style={styles.capacityValue}>
              {listeners} / {capacity} Kişi
            </Text>
          </View>
          <View style={styles.joinBtn}>
            <Text style={styles.joinBtnText}>Odaya Katıl</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 38,
    marginBottom: 18,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  coverWrap: {
    height: 190,
    borderTopLeftRadius: 38,
    borderTopRightRadius: 38,
    overflow: "hidden",
    backgroundColor: "#DCC5AE",
    position: "relative",
  },
  coverImage: {
    width: "100%",
    height: "100%",
  },
  coverFallback: {
    flex: 1,
    backgroundColor: "#D8C3AB",
  },
  badges: {
    position: "absolute",
    top: 14,
    left: 16,
    flexDirection: "row",
    gap: 8,
  },
  livePill: {
    backgroundColor: "#F28A1A",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  liveText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  listenPill: {
    backgroundColor: "rgba(255,255,255,0.35)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  listenText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 22,
  },
  title: {
    fontSize: 42 / 2,
    fontWeight: "800",
    color: "#111827",
    marginBottom: 10,
  },
  hostRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#A34A38",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  avatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 999,
  },
  avatarText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  host: {
    flex: 1,
    fontSize: 32 / 2,
    color: "#334155",
  },
  tagsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  tagPill: {
    borderRadius: 8,
    backgroundColor: "#FFF1E3",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagText: {
    color: "#E87916",
    fontSize: 12,
    fontWeight: "500",
  },
  separator: {
    height: 1,
    backgroundColor: "#E9EDF2",
    marginBottom: 16,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  capacityLabel: {
    color: "#94A3B8",
    fontSize: 13,
    marginBottom: 2,
  },
  capacityValue: {
    color: "#111827",
    fontSize: 31 / 2,
    fontWeight: "700",
  },
  joinBtn: {
    backgroundColor: "#E87F1A",
    height: 48,
    paddingHorizontal: 26,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#E87F1A",
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  joinBtnText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
});
