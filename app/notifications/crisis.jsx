import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const DANGER = "#B91C1C";
const PRIMARY = "#A34A38";

// Kriz sorumlusuna gelen "Acil destek" bildiriminin ayrıntı ekranı.
export default function CrisisAlertScreen() {
  const params = useLocalSearchParams();
  const text = (key) => String(Array.isArray(params[key]) ? params[key][0] : params[key] || "").trim();
  const targetId = text("target_user_id");
  const roomId = text("room_id");
  const targetName = text("target_name") || "Kullanıcı";
  const roomTitle = text("room_title") || "Grup sohbeti";
  const reporter = text("reporter_name") || "Masa yöneticisi";
  const note = text("note");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <AppHeader title="Acil destek" showBack onBackPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.alertBox} accessibilityRole="alert">
          <Ionicons name="warning-outline" size={28} color={DANGER} />
          <Text style={styles.alertTitle}>{targetName} için acil destek istendi</Text>
          <Text style={styles.alertMeta}>{roomTitle} · {reporter} bildirdi</Text>
        </View>

        <Text style={styles.label}>Masa yöneticisinin notu</Text>
        <Text style={styles.noteText}>{note || "Not yazılmadı."}</Text>

        <Text style={styles.tip}>
          Kullanıcıya özel destek mesajı gönderildi. Durum acilse 112 aranmalıdır.
        </Text>

        {targetId ? (
          <TouchableOpacity
            style={styles.primaryBtn}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/appointment/detail", params: { id: targetId, role: "user", name: targetName } })}
          >
            <Text style={styles.primaryText}>Kullanıcının profilini aç</Text>
          </TouchableOpacity>
        ) : null}
        {roomId ? (
          <TouchableOpacity style={styles.secondaryBtn} accessibilityRole="button" onPress={() => router.push(`/rooms/${roomId}`)}>
            <Text style={styles.secondaryText}>Odaya git</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { padding: 20, gap: 8 },
  alertBox: { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5", borderWidth: 1, borderRadius: 18, padding: 18, alignItems: "flex-start", gap: 8 },
  alertTitle: { fontSize: 20, fontWeight: "800", color: "#7F1D1D" },
  alertMeta: { fontSize: 14, color: "#7A4B3A" },
  label: { marginTop: 18, fontSize: 13, fontWeight: "700", color: "#51392D" },
  noteText: { fontSize: 16, lineHeight: 24, color: "#2B2220" },
  tip: { marginTop: 14, fontSize: 14, lineHeight: 21, color: "#7C6A5E" },
  primaryBtn: { marginTop: 22, minHeight: 50, borderRadius: 16, backgroundColor: DANGER, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryBtn: { marginTop: 10, minHeight: 50, borderRadius: 16, backgroundColor: "#FBF1EC", alignItems: "center", justifyContent: "center" },
  secondaryText: { color: PRIMARY, fontSize: 16, fontWeight: "700" },
});
