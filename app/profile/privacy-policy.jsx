import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { SECTIONS } from "../src/lib/legalContent";
import { MaterialIcons } from "@expo/vector-icons";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";
const BG = SETTINGS.background;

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
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <AppHeader title="Gizlilik Politikası" showBack onBackPress={backToSettings} backgroundColor={BG} />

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
  screen: SETTINGS.page,
  content: { width: "100%", maxWidth: SETTINGS.maxWidth, alignSelf: "center", paddingBottom: 36 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: SETTINGS.surface,
    backgroundColor: BG,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: SETTINGS.headerTitle,
  headerSpacer: { width: 40 },
  heroCard: { marginHorizontal: 20, marginTop: 20, marginBottom: 8, gap: 8 },
  heroIconWrap: SETTINGS.icon,
  heroTitle: SETTINGS.heading,
  heroText: SETTINGS.body,
  sectionList: { paddingHorizontal: 20, paddingTop: 16, gap: 0 },
  sectionCard: { paddingVertical: 22, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: SETTINGS.border },
  sectionTitle: SETTINGS.label,
  bulletRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 10 },
  bulletDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: PRIMARY,
    marginTop: 7,
  },
  bulletText: { ...SETTINGS.body, flex: 1 },
});
