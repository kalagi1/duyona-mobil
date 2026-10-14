import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const OPTIONS = [
  { label: "Gönderi Oluştur", pathname: "/post/select", extra: { share_type: "post" } },
  { label: "Düşünce Paylaş", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "thought", locked_category: "1" } },
  { label: "Ses Paylaş", pathname: "/post/create", extra: { share_type: "post", text_only: "1", text_category: "audio", locked_category: "1" } },
  { label: "Video Paylaş", pathname: "/post/video", extra: { share_type: "post" } },
];

export default function AgendaShareScreen() {
  const params = useLocalSearchParams();
  const agendaId = String(params?.agenda_id || "");
  const agendaTitle = String(params?.agenda_title || "Gündem");

  const go = (option) => {
    router.replace({
      pathname: option.pathname,
      params: {
        ...option.extra,
        agenda_id: agendaId,
        agenda_title: agendaTitle,
      },
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeButton}>
          <Ionicons name="close" size={22} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{agendaTitle} için paylaş</Text>
        <View style={{ width: 42 }} />
      </View>
      <View style={styles.content}>
        {OPTIONS.map((option) => (
          <TouchableOpacity key={option.label} style={styles.optionCard} activeOpacity={0.92} onPress={() => go(option)}>
            <Text style={styles.optionLabel}>{option.label}</Text>
            <Ionicons name="chevron-forward" size={18} color="#9ca3af" />
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F6F7F9" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eef0f4",
  },
  closeButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f6f7f9",
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: "#111827" },
  content: { padding: 16, gap: 12 },
  optionCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  optionLabel: { flex: 1, fontSize: 15, fontWeight: "700", color: "#111827" },
});
