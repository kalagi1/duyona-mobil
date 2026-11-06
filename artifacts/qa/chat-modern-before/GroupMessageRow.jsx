import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import AvatarWithFallback from "./AvatarWithFallback";

export default function GroupMessageRow({ enabled, message, onOpenProfile, marginTop = 12, children }) {
  if (!enabled) return children;
  const name = message.senderName || "Kullanıcı";
  const username = String(message.senderUsername || "").replace(/^@+/, "");
  const profileLabel = `${name}${username ? `, @${username}` : ""} profilini aç`;
  const disabled = !message.senderId;

  return (
    <View style={[styles.row, { marginTop }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={profileLabel}
        disabled={disabled}
        onPress={onOpenProfile}
        style={styles.avatarButton}
      >
        <AvatarWithFallback uri={message.senderAvatar} label={name} style={styles.avatar} fallbackStyle={styles.avatarFallback} />
      </TouchableOpacity>
      <View style={styles.content}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={profileLabel}
          disabled={disabled}
          onPress={onOpenProfile}
          style={styles.identity}
        >
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.name}>{name}</Text>
          {username ? <Text numberOfLines={1} ellipsizeMode="tail" style={styles.username}>@{username}</Text> : null}
        </TouchableOpacity>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", alignSelf: "flex-start", maxWidth: "92%", gap: 8 },
  avatarButton: { width: 36, height: 40, flexShrink: 0, justifyContent: "center" },
  avatar: { width: 36, height: 36, borderRadius: 18 },
  avatarFallback: { backgroundColor: "#F2E8E3" },
  content: { minWidth: 0, flexShrink: 1 },
  identity: { minWidth: 0, maxWidth: "100%", paddingBottom: 5 },
  name: { color: "#A34A38", fontSize: 12, fontWeight: "700", flexShrink: 1 },
  username: { color: "#7A7370", fontSize: 11, marginTop: 2, flexShrink: 1 },
});
