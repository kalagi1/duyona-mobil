import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { EmptyState, PRIMARY, SearchField, SectionCard } from "./_settingsShared";

const BG = "#FFFFFF";
const TELEFON = "05441558913";
const EPOSTA = "info@duyona.com";
const WEB = "https://www.duyona.com";

const FAQ = [
  {
    soru: "Duyona nedir?",
    cevap:
      "Duyona, iyi oluşu destekleyen içerikleri, topluluk paylaşım alanlarını ve güvenli etkileşim araçlarını bir araya getiren dijital bir platformdur.",
  },
  {
    soru: "Kimler bu platformu kullanabilir?",
    cevap:
      "Platformu yalnızca 18 yaş ve üzerindeki kişiler kullanabilir. Topluluk odalarını yöneten masa yöneticileri başvuru ve onay sürecinden geçer.",
  },
  {
    soru: "Masa yöneticisi kimdir?",
    cevap:
      "Grup odalarını yöneten, psikoloji eğitimi almış gönüllü kişilerdir. Başvuru sonrası belgeleri onaylanan kişiler masa yöneticisi olabilir.",
  },
  {
    soru: "Görüşmeler gizli mi kalıyor?",
    cevap:
      "Paylaşımlar ve topluluk etkileşimleri gizlilik politikamız ve KVKK kapsamında korunur. İçerikler yalnızca güvenlik, moderasyon ve yasal zorunluluklar kapsamında işlenir.",
  },
  {
    soru: "Acil durumda yardım alabilir miyim?",
    cevap:
      "Duyona bir kriz müdahale uygulaması değildir. Acil bir durumda lütfen 112 ya da 183 gibi resmi yardım hatlarını arayın.",
  },
  {
    soru: "Profil gizliliğimi nasıl koruyabilirim?",
    cevap:
      "Profilindeki görünür bilgileri düzenleyebilir, rahatsız edici kullanıcıları engelleyebilir ve uygunsuz içerikleri bildirebilirsin.",
  },
  {
    soru: "Aboneliğimi nasıl iptal edebilirim?",
    cevap:
      "Abonelik iptali uygulama mağazası üzerinden yapılır. Android için Google Play Store abonelikler, iOS için Apple Kimliği > Abonelikler ekranını kullanabilirsin.",
  },
  {
    soru: "Uygunsuz içerik veya kullanıcıyı nasıl bildiririm?",
    cevap:
      "Her gönderi, yorum ve profil üzerinde bulunan üç nokta menüsünden Bildir, Engelle ve Gizle seçeneklerini kullanabilirsin. Güvenlik ekibimiz gelen bildirimleri öncelikli inceler ve en geç 24 saat içinde aksiyon alır.",
  },
];

const CONTACT_ACTIONS = [
  {
    key: "phone",
    icon: "call",
    title: "Telefon",
    value: "0544 155 89 13",
    hint: "Doğrudan ara",
    tone: "#16A34A",
    soft: "#DCFCE7",
    onPress: () => Linking.openURL(`tel:${TELEFON}`),
  },
  {
    key: "mail",
    icon: "mail-outline",
    title: "E-posta",
    value: EPOSTA,
    hint: "Mesaj gönder",
    tone: "#2563EB",
    soft: "#DBEAFE",
    onPress: () => Linking.openURL(`mailto:${EPOSTA}`),
  },
  {
    key: "web",
    icon: "language",
    title: "Web",
    value: "duyona.com",
    hint: "Siteyi aç",
    tone: PRIMARY,
    soft: "#FDE8DD",
    onPress: () => Linking.openURL(WEB),
  },
];

export default function HelpCenterScreen() {
  const [activeTab, setActiveTab] = useState("support");
  const [openIndex, setOpenIndex] = useState(null);
  const [query, setQuery] = useState("");

  const filteredFaq = useMemo(() => {
    const normalized = String(query || "").trim().toLocaleLowerCase("tr-TR");
    if (!normalized) return FAQ;
    return FAQ.filter((item) => {
      const haystack = `${item.soru} ${item.cevap}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(normalized);
    });
  }, [query]);

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Yardım Merkezi"
          subtitle="Destek ve sık sorulanlar"
          showBack
          onBackPress={() => router.back()}
          centerTitle={false}
          bordered
          backgroundColor="#FFFFFF"
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
        <View style={styles.tabShell}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "support" && styles.tabButtonActive]}
            onPress={() => setActiveTab("support")}
          >
            <MaterialIcons
              name="support-agent"
              size={16}
              color={activeTab === "support" ? "#FFFFFF" : "#94A3B8"}
            />
            <Text style={[styles.tabText, activeTab === "support" && styles.tabTextActive]}>Destek</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "faq" && styles.tabButtonActive]}
            onPress={() => setActiveTab("faq")}
          >
            <MaterialIcons
              name="quiz"
              size={16}
              color={activeTab === "faq" ? "#FFFFFF" : "#94A3B8"}
            />
            <Text style={[styles.tabText, activeTab === "faq" && styles.tabTextActive]}>SSS</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.summaryRow}>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>24 saat</Text>
            <Text style={styles.summaryLabel}>Yanıt süresi</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>09-18</Text>
            <Text style={styles.summaryLabel}>Destek saati</Text>
          </SectionCard>
          <SectionCard style={styles.summaryCard}>
            <Text style={styles.summaryValue}>3</Text>
            <Text style={styles.summaryLabel}>Aktif kanal</Text>
          </SectionCard>
        </View>

        {activeTab === "support" ? (
          <>
            <SectionLabel title="İletişim Kanalları" text="İhtiyacına göre en hızlı kanalı seçebilirsin." />
            <View style={styles.contactGrid}>
              {CONTACT_ACTIONS.map((item) => (
                <TouchableOpacity key={item.key} style={styles.contactCard} activeOpacity={0.92} onPress={item.onPress}>
                  <View style={[styles.contactIconWrap, { backgroundColor: item.soft }]}>
                    <MaterialIcons name={item.icon} size={22} color={item.tone} />
                  </View>
                  <Text style={styles.contactTitle}>{item.title}</Text>
                  <Text style={styles.contactValue} numberOfLines={1}>
                    {item.value}
                  </Text>
                  <View style={styles.contactFoot}>
                    <Text style={[styles.contactHint, { color: item.tone }]}>{item.hint}</Text>
                    <MaterialIcons name="north-east" size={16} color={item.tone} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            <SectionLabel title="Acil Durum ve Kriz Desteği" text="Kriz anlarında uygulama dışı resmi destek hatlarını kullan." />
            <View style={styles.noticeCard}>
              <View style={styles.noticeIcon}>
                <MaterialIcons name="emergency-share" size={22} color="#DC2626" />
              </View>
              <View style={styles.noticeCopy}>
                <Text style={styles.noticeTitle}>Duyona bir kriz müdahale ya da tıbbi uygulama değildir</Text>
                <Text style={styles.noticeText}>
                  Buradaki içerikler ve topluluk paylaşımları profesyonel psikolojik
                  veya tıbbi yardımın yerine geçmez. Kendine ya da bir başkasına zarar
                  verme düşüncen varsa, lütfen hemen aşağıdaki hatlardan birini ara.
                </Text>
                <View style={styles.crisisRow}>
                  <TouchableOpacity
                    style={styles.crisisBtn}
                    onPress={() => Linking.openURL("tel:112")}
                  >
                    <MaterialIcons name="call" size={16} color="#DC2626" />
                    <Text style={styles.crisisBtnText}>112 · Acil</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.crisisBtn}
                    onPress={() => Linking.openURL("tel:183")}
                  >
                    <MaterialIcons name="call" size={16} color="#DC2626" />
                    <Text style={styles.crisisBtnText}>183 · Sosyal Destek</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <SectionLabel
              title="Topluluk Güvenliği"
              text="Rumuz ile paylaşımlarda da sıfır tolerans politikası uygulanır."
            />
            <View style={styles.safetyCard}>
              <View style={styles.safetyIcon}>
                <MaterialIcons name="shield" size={22} color={PRIMARY} />
              </View>
              <View style={styles.safetyCopy}>
                <Text style={styles.safetyTitle}>Şikayet, engelle ve gizle araçları aktif</Text>
                <Text style={styles.safetyText}>
                  Uygunsuz içerikleri akıştan anında kaldırmak için gönderi menüsündeki{" "}
                  <Text style={styles.safetyStrong}>Gizle</Text>, kullanıcıyı tamamen kesmek için{" "}
                  <Text style={styles.safetyStrong}>Engelle</Text>, inceleme başlatmak için{" "}
                  <Text style={styles.safetyStrong}>Bildir</Text> seçeneklerini kullanabilirsin.
                </Text>
                <Text style={styles.safetyText}>
                  Moderasyon talepleri en geç 24 saat içinde incelenir. Ek destek için{" "}
                  <Text style={styles.safetyStrong}>info@duyona.com</Text> adresine yazabilir veya{" "}
                  <Text style={styles.safetyStrong}>0544 155 89 13</Text> numarasını arayabilirsin.
                </Text>
              </View>
            </View>

            <View style={styles.metaStrip}>
              <MetaChip icon="schedule" text="Hafta içi 09:00-18:00" />
              <MetaChip icon="mark-email-read" text="24 saat içinde dönüş" />
              <MetaChip icon="gpp-good" text="İhlaller 24 saat içinde incelenir" />
            </View>
          </>
        ) : (
          <>
            <SectionLabel title="Sık Sorulan Sorular" text="Aradığın cevabı daha hızlı bulmak için filtrele." />
            <SearchField value={query} onChangeText={setQuery} placeholder="Sorularda ara..." />

            {filteredFaq.length === 0 ? (
              <View style={styles.emptyCard}>
                <EmptyState
                  icon="search-off"
                  title="Sonuç bulunamadı"
                  text="Başka bir kelime deneyebilir ya da destek kanallarından bize ulaşabilirsin."
                />
              </View>
            ) : (
              <View style={styles.faqList}>
                {filteredFaq.map((item, index) => {
                  const isOpen = openIndex === index;
                  return (
                    <TouchableOpacity
                      key={item.soru}
                      activeOpacity={0.9}
                      onPress={() => setOpenIndex(isOpen ? null : index)}
                      style={[styles.faqCard, isOpen && styles.faqCardOpen]}
                    >
                      <View style={styles.faqHeader}>
                        <View style={styles.faqQuestionWrap}>
                          <View style={[styles.faqMarker, isOpen && styles.faqMarkerActive]} />
                          <Text style={styles.faqQuestion}>{item.soru}</Text>
                        </View>
                        <MaterialIcons
                          name={isOpen ? "remove" : "add"}
                          size={20}
                          color={isOpen ? PRIMARY : "#94A3B8"}
                        />
                      </View>
                      {isOpen ? (
                        <View style={styles.faqBody}>
                          <Text style={styles.faqAnswer}>{item.cevap}</Text>
                          {item.soru === "Aboneliğimi nasıl iptal edebilirim?" ? (
                            <TouchableOpacity
                              onPress={() =>
                                Linking.openURL(
                                  Platform.OS === "android"
                                    ? "https://play.google.com/store/account/subscriptions"
                                    : "https://apps.apple.com/account/subscriptions"
                                )
                              }
                              style={styles.subscriptionAction}
                            >
                              <MaterialIcons name="cancel" size={18} color={PRIMARY} />
                              <Text style={styles.subscriptionActionText}>Abonelik ekranını aç</Text>
                              <MaterialIcons name="open-in-new" size={16} color={PRIMARY} />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SectionLabel({ title, text }) {
  return (
    <View style={styles.sectionLabelWrap}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionText}>{text}</Text>
    </View>
  );
}

function MetaChip({ icon, text }) {
  return (
    <View style={styles.metaChip}>
      <MaterialIcons name={icon} size={16} color="#475569" />
      <Text style={styles.metaChipText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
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
  content: {
    paddingHorizontal: 16,
    paddingBottom: 42,
    paddingTop: 12,
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  summaryCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  summaryLabel: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 15,
    color: "#7C8798",
    fontWeight: "700",
    textAlign: "center",
  },
  tabShell: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    flexDirection: "row",
    gap: 4,
    backgroundColor: "#FFFFFF",
  },
  tabButton: {
    flex: 1,
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: 14,
    backgroundColor: "#F7F8FA",
  },
  tabButtonActive: {
    backgroundColor: "#000000",
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#94A3B8",
  },
  tabTextActive: {
    color: "#FFFFFF",
  },
  sectionLabelWrap: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  sectionText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
  contactGrid: {
    gap: 10,
    marginBottom: 22,
  },
  contactCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#EEF2F7",
  },
  contactIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  contactTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  contactValue: {
    marginTop: 4,
    fontSize: 12,
    color: "#64748B",
  },
  contactFoot: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  contactHint: {
    fontSize: 13,
    fontWeight: "700",
  },
  noticeCard: {
    marginBottom: 18,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#F5D3D0",
    padding: 14,
    flexDirection: "row",
    gap: 12,
  },
  noticeIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  noticeCopy: {
    flex: 1,
  },
  noticeTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },
  noticeText: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 19,
    color: "#64748B",
  },
  crisisRow: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  crisisBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#F5D3D0",
  },
  crisisBtnText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#DC2626",
  },
  safetyCard: {
    marginBottom: 18,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#F0DFDB",
    padding: 14,
    flexDirection: "row",
    gap: 12,
  },
  safetyIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#FFF4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  safetyCopy: {
    flex: 1,
  },
  safetyTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 4,
  },
  safetyText: {
    fontSize: 12,
    lineHeight: 19,
    color: "#64748B",
    marginTop: 4,
  },
  safetyStrong: {
    fontWeight: "800",
    color: PRIMARY,
  },
  metaStrip: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  metaChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7EDF4",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metaChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#EEF2F7",
   ...EMPTY_LAYOUT },
  faqList: {
    gap: 8,
  },
  faqCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F7",
    overflow: "hidden",
  },
  faqCardOpen: {
    borderColor: "#F2C8B3",
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 2,
  },
  faqHeader: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  faqQuestionWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  faqMarker: {
    marginTop: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#CBD5E1",
  },
  faqMarkerActive: {
    backgroundColor: PRIMARY,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "700",
    color: "#0F172A",
  },
  faqBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 2,
  },
  faqAnswer: {
    fontSize: 12,
    lineHeight: 20,
    color: "#64748B",
  },
  subscriptionAction: {
    marginTop: 14,
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: "#FFF5EF",
    borderWidth: 1,
    borderColor: "#F6D8C6",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  subscriptionActionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
  },
});
