import { INTRO_TEXT, TERMS } from "../src/lib/legalContent";
import { router } from "expo-router";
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
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Kullanım Koşulları"
            subtitle="Temel kullanım çerçevesi"
            showBack
            onBackPress={() => router.back()}
            centerTitle={false}
            bordered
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
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  content: {
    paddingBottom: 40,
  },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
  },
  summaryCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#111827",
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "700",
    color: "#7C8798",
    textAlign: "center",
  },
  introCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E8EEF5",
    padding: 14,
  },
  introText: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 21,
  },
  tabScroll: {
    flexGrow: 0,
    marginBottom: 16,
  },
  tabRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  tabChipActive: {
    backgroundColor: "#000000",
    borderColor: "#000000",
  },
  tabChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  tabChipTextActive: {
    color: "#FFFFFF",
  },
  cardsWrap: {
    gap: 12,
    paddingHorizontal: 16,
  },
  termCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: `${PRIMARY}10`,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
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
    fontWeight: "900",
  },
  termTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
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
  termText: {
    flex: 1,
    fontSize: 13,
    color: "#475569",
    lineHeight: 21,
  },
});
