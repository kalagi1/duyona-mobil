import { backToSettings } from "../src/lib/settingsNavigation";
import { SETTINGS } from "../src/theme/settings";
import { INTRO_TEXT, TERMS } from "../src/lib/legalContent";
import { useMemo, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { SectionCard } from "./_settingsShared";

const PRIMARY = "#A34A38";

const TABS = [
  { key: "all", label: "Tümü" },
  { key: "genel", label: "Genel" },
  { key: "hizmet", label: "Hizmet" },
  { key: "guvenlik", label: "Güvenlik" },
  { key: "hukuk", label: "Hukuk" },
];

export default function TermsScreen() {
  const [activeTab, setActiveTab] = useState("all");
  // Randevu/psikolog akisi mobil uygulamadan tamamen kaldirildi (web'e tasindi),
  // bu maddeler her iki platformda da gosterilmiyor. iOS'ta ek olarak rumuzlu
  // iletisim ve sesli/goruntulu gorusme maddeleri de gizleniyor.
  const HIDDEN_TITLES =
    Platform.OS === "ios"
      ? ["Rumuzlu İletişim", "Sesli ve Görüntülü Görüşme", "Psikolog Hizmetleri", "Ödeme ve Randevu"]
      : ["Psikolog Hizmetleri", "Ödeme ve Randevu"];
  const visibleTerms = TERMS.filter((item) => !HIDDEN_TITLES.includes(item.title));

  const filteredTerms = useMemo(() => {
    if (activeTab === "all") return visibleTerms;
    return visibleTerms.filter((item) => item.group === activeTab);
  }, [activeTab, visibleTerms]);

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Kullanım Koşulları"
            subtitle="Temel kullanım çerçevesi"
            showBack
            onBackPress={backToSettings}
            centerTitle={false}
            bordered={false}
            backgroundColor="#FFFFFF"
            iconButtonStyle={styles.headerIconButton}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
        </View>

        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>{visibleTerms.length}</Text>
            <Text style={styles.summaryLabel}>Toplam madde</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>4</Text>
            <Text style={styles.summaryLabel}>Ana başlık</Text>
          </SectionCard>
        </View>

        <View style={styles.introCard}>
          <Text style={styles.introText}>{INTRO_TEXT}</Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabRow}
          style={styles.tabScroll}
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tabChip, isActive ? styles.tabChipActive : null]}
              >
                <Text style={[styles.tabChipText, isActive ? styles.tabChipTextActive : null]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.cardsWrap}>
          {filteredTerms.map((section) => (
            <View key={section.no} style={styles.termCard}>
              <View style={styles.termHeader}>
                <View style={styles.termNumber}>
                  <Text style={styles.termNumberText}>{section.no}</Text>
                </View>
                <Text style={styles.termTitle}>{section.title}</Text>
              </View>

              <View style={styles.termBody}>
                {section.items.map((item, index) => (
                  <View key={`${section.no}-${index}`} style={styles.termLine}>
                    <View style={styles.termDot} />
                    <Text style={styles.termText}>{item}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: SETTINGS.page,
  content: { width: "100%", maxWidth: SETTINGS.maxWidth, alignSelf: "center", paddingBottom: 40 },
  headerShell: SETTINGS.headerShell,
  headerIconButton: { borderWidth: 0, backgroundColor: SETTINGS.surface },
  headerTitle: SETTINGS.headerTitle,
  headerSubtitle: SETTINGS.headerSubtitle,
  summaryRow: { flexDirection: "row", marginHorizontal: 20, marginTop: 20, marginBottom: 20, borderRadius: SETTINGS.radius, overflow: "hidden" },
  summaryCard: { flex: 1, borderWidth: 0, borderRadius: 0, backgroundColor: SETTINGS.surface, paddingVertical: 12, paddingHorizontal: 10, alignItems: "flex-start", justifyContent: "center" },
  summaryValue: { ...SETTINGS.label, fontSize: 16 },
  summaryLabel: { ...SETTINGS.caption, marginTop: 3 },
  introCard: { marginHorizontal: 20, marginBottom: 24, paddingVertical: 4 },
  introText: SETTINGS.body,
  tabScroll: {
    flexGrow: 0,
    marginBottom: 16,
  },
  tabRow: { paddingHorizontal: 20, gap: 8 },
  tabChip: SETTINGS.chip,
  tabChipActive: SETTINGS.chipActive,
  tabChipText: SETTINGS.caption,
  tabChipTextActive: { color: SETTINGS.white },
  cardsWrap: { paddingHorizontal: 20, gap: 0 },
  termCard: { borderWidth: 0, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: SETTINGS.border, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 22 },
  termHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  termNumber: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: `${PRIMARY}15`,
    alignItems: "center",
    justifyContent: "center",
  },
  termNumberText: {
    color: PRIMARY,
    fontSize: 12,
    fontWeight: "600",
  },
  termTitle: { ...SETTINGS.label, flex: 1 },
  termBody: {
    gap: 10,
  },
  termLine: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  termDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: PRIMARY,
    marginTop: 7,
  },
  termText: { ...SETTINGS.body, flex: 1 },
});
