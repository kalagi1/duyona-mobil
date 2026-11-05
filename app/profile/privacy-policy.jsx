import { SECTIONS } from "../src/lib/legalContent";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";
const BG = "#F8FAFC";

export default function PrivacyPolicyScreen() {
  const visibleSections = Platform.OS === "ios"
    ? SECTIONS.map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            !item.includes("Psikolog Görüşme Verileri") &&
            !item.includes("Psikolog randevu sistemi") &&
            !item.includes("Sohbet ve İletişim Verileri") &&
            !item.includes("görüntülü görüşme meta verileri"),
        ),
      }))
      .filter((section) => section.items.length > 0)
    : SECTIONS;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppHeader title="Gizlilik Politikası" showBack onBackPress={() => router.back()} backgroundColor={BG} />

        <View style={styles.heroCard}>
          <View style={styles.heroIconWrap}>
            <MaterialIcons name="verified-user" size={28} color={PRIMARY} />
          </View>
          <Text style={styles.heroTitle}>Kişisel Verilerin Korunması</Text>
          <Text style={styles.heroText}>
            Bu Gizlilik Politikası, Duyona mobil uygulamasını kullanan kullanıcıların kişisel
            verilerinin nasıl toplandığını, işlendiğini ve korunduğunu açıklar.
          </Text>
        </View>

        <View style={styles.sectionList}>
          {visibleSections.map((section) => (
            <View key={section.title} style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              {section.items.map((item) => (
                <View key={item} style={styles.bulletRow}>
                  <View style={styles.bulletDot} />
                  <Text style={styles.bulletText}>{item}</Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  content: { paddingBottom: 36 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    backgroundColor: BG,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "700", color: "#0F172A", flex: 1, textAlign: "center" },
  headerSpacer: { width: 40 },
  heroCard: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: "#FFF7ED",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heroTitle: { fontSize: 19, fontWeight: "800", color: "#7C2D12" },
  heroText: { marginTop: 10, fontSize: 14, lineHeight: 22, color: "#9A3412" },
  sectionList: { paddingHorizontal: 16, paddingTop: 16, gap: 12 },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#EEF2F7",
  },
  sectionTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A", marginBottom: 12 },
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
  bulletDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: PRIMARY,
    marginTop: 7,
  },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 21, color: "#475569" },
});
