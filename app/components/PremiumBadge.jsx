import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

export function isPremiumActive(user) {
  const premium = [true, 1, "1"].includes(user?.is_premium);
  if (!premium) return false;
  if (!user?.premium_until) return true;
  const expiresAt = Date.parse(user.premium_until);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

export default function PremiumBadge({ user, size = 16, variant = "icon" }) {
  if (!isPremiumActive(user)) return null;
  if (variant === "profile") {
    return <View accessible accessibilityLabel="Premium üye" style={styles.badge}>
      <View style={styles.emblem}><Ionicons name="diamond" size={13} color="#9C6B24" /></View>
      <Text style={styles.label}>PREMIUM</Text>
    </View>;
  }
  return <Ionicons name="diamond" accessibilityLabel="Premium üye" size={size} color="#C28A21" style={{ marginLeft: 5 }} />;
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 4, paddingRight: 10, paddingVertical: 4, borderRadius: 18, backgroundColor: "#FFF7E7", borderWidth: 1, borderColor: "#EED9AF" },
  emblem: { width: 23, height: 23, borderRadius: 12, backgroundColor: "#F4E3BF", alignItems: "center", justifyContent: "center" },
  label: { color: "#886027", fontSize: 10, letterSpacing: 1.1, fontWeight: "800" },
});
