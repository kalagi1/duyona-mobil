import { storyReplyPreview } from "../src/lib/storyReply";
import { MaterialIcons } from "@expo/vector-icons";
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { formatMessageTime } from "../src/services/directMessages";
const PRIMARY = "#A34A38";
const getInitials = (name) => {
  const cleaned = String(name || "K")
    .replace(/Dr\.\s*|Psk\.\s*/gi, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toLocaleUpperCase("tr-TR");
  return (parts[0]?.[0] || "K").toLocaleUpperCase("tr-TR");
};

const inferConversationType = (item) => {
  const role = String(item?.participant?.role || "").toLowerCase();
  const name = String(item?.participant?.name || "").toLowerCase();
  if (role.includes("psychologist") || role.includes("psikolog") || name.startsWith("psk.") || name.startsWith("dr.")) {
    return "psikolog";
  }
  if (role.includes("support") || name.includes("destek")) {
    return "destek";
  }
  return "kullanici";
};

const avatarColorFor = (type, index) => {
  const palette = ["#0EA5E9", "#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#6366F1"];
  if (type === "psikolog") return PRIMARY;
  if (type === "destek") return "#6366F1";
  return palette[index % palette.length];
};


export default function MessageRow({ item, index, pinned, onPress, onLongPress, contact = false, busy = false, disabled = false }) {
  const unread = Number(item?.unreadCount || 0) > 0;
  const type = inferConversationType(item);
  const avatarColor = avatarColorFor(type, index + 2);

  return (
    <TouchableOpacity
      activeOpacity={0.55}
      disabled={disabled || busy}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={400}
      style={[styles.row, unread && styles.rowUnread]}
    >
      {unread ? <View style={styles.unreadRail} /> : null}

      <View style={styles.rowAvatarBox}>
        {item?.participant?.avatar_url ? (
          <Image source={{ uri: item.participant.avatar_url }} style={styles.rowAvatarImage} />
        ) : (
          <View style={[styles.rowAvatarFallback, { backgroundColor: avatarColor }]}>
            {type === "destek" ? (
              <MaterialIcons name="support-agent" size={25} color="#fff" />
            ) : (
              <Text style={styles.rowAvatarInitials}>{getInitials(item?.participant?.name)}</Text>
            )}
          </View>
        )}
        {item?.isOnline ? <View style={styles.rowOnlineDot} /> : null}
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTop}>
          <Text style={[styles.rowName, unread && styles.rowNameUnread]} numberOfLines={1}>
            {item?.participant?.name || "Kullanıcı"}
          </Text>
          {!contact && <View style={styles.rowTopMeta}>
            {pinned ? <MaterialIcons name="push-pin" size={12} color="#F97316" /> : null}
            <Text style={[styles.rowTime, unread && styles.rowTimeUnread]}>
              {formatMessageTime(item?.lastMessageAt)}
            </Text>
          </View>}
        </View>

        <View style={styles.rowBottom}>
          {!contact && type === "psikolog" && !unread ? (
            <MaterialIcons name="done-all" size={14} color="#9CA3AF" style={{ marginRight: 4 }} />
          ) : null}
          <Text style={[styles.rowPreview, unread && styles.rowPreviewUnread]} numberOfLines={1}>
            {storyReplyPreview(item?.lastMessage) || "Sohbet başlatmak için dokun."}
          </Text>
          {unread ? (
            <View style={styles.rowUnreadBadge}>
              <Text style={styles.rowUnreadBadgeText}>{Number(item.unreadCount || 0)}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {busy ? <ActivityIndicator size="small" color={PRIMARY} /> : <MaterialIcons name="chevron-right" size={18} color="#D1D5DB" style={{ marginLeft: 4 }} />}
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: "transparent",
  },
rowUnread: {
    backgroundColor: "#FFF9F6",
  },
unreadRail: {
    position: "absolute",
    left: 0,
    top: 14,
    bottom: 14,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: PRIMARY,
  },
rowAvatarBox: {
    position: "relative",
  },
rowAvatarFallback: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: "center",
    alignItems: "center",
  },
rowAvatarImage: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#E5E7EB",
  },
rowAvatarInitials: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
rowOnlineDot: {
    position: "absolute",
    bottom: -1,
    right: -1,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: "#22C55E",
    borderWidth: 2.5,
    borderColor: "#fff",
  },
rowBody: {
    flex: 1,
    marginLeft: 14,
  },
rowTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
rowName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#121826",
    flex: 1,
    marginRight: 8,
  },
rowNameUnread: {
    fontWeight: "800",
  },
rowTopMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
rowTime: {
    fontSize: 12,
    color: "#98A2B3",
    fontWeight: "500",
  },
rowTimeUnread: {
    color: PRIMARY,
    fontWeight: "600",
  },
rowBottom: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
  },
rowPreview: {
    flex: 1,
    fontSize: 13,
    color: "#98A2B3",
    fontWeight: "400",
  },
rowPreviewUnread: {
    color: "#475467",
    fontWeight: "600",
  },
rowUnreadBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 11,
    minWidth: 22,
    height: 22,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 6,
    marginLeft: 10,
    marginTop: 2,
  },
rowUnreadBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  }});
