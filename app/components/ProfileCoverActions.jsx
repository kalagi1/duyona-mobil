import { CLOSE_FRIENDS } from "../src/theme/closeFriends";
import { AppBackButton } from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, TouchableOpacity, View } from "react-native";

export default function ProfileCoverActions({ top, isOwnProfile, isCloseFriend, onCloseFriend, onMore }) {
  const button = (icon, label, onPress, color = "#252A34") => <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.button} activeOpacity={0.8}><Ionicons name={icon} size={20} color={color} /></TouchableOpacity>;
  return <View pointerEvents="box-none" style={[styles.row, { top: top + 8 }]}>
    <AppBackButton onPress={() => router.canGoBack() ? router.back() : router.replace("/home")} />
    <View style={styles.actions}>
      {isOwnProfile ? <>
        {button("create-outline", "Profili düzenle", () => router.push("/profile/edit"))}
        {button("settings-outline", "Profil ayarları", () => router.push("/profile/menu"))}
      </> : <>
        {button(isCloseFriend ? "star" : "star-outline", "Yakın arkadaş", onCloseFriend, CLOSE_FRIENDS.primary)}
        {button("ellipsis-horizontal", "Profil seçenekleri", onMore)}
      </>}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  row: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center", zIndex: 10 },
  actions: { flexDirection: "row", gap: 8 },
  button: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.94)" },
});
