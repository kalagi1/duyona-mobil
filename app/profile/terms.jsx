import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import { SectionCard } from "./_settingsShared";

const PRIMARY = "#A34A38";

const INTRO_TEXT =
  'İşbu Kullanım Şartları ("Sözleşme"), Duyona mobil uygulaması, web sitesi, bağlı hizmetleri, içerikleri ve tüm dijital servislerinin ("Platform") kullanımına ilişkin koşulları düzenler. Platformu kullanan her kullanıcı ("Kullanıcı"), bu Sözleşme\'yi okuduğunu, anladığını ve kabul ettiğini beyan eder.';

const TABS = [
  { key: "all", label: "Tümü" },
  { key: "genel", label: "Genel" },
  { key: "hizmet", label: "Hizmet" },
  { key: "guvenlik", label: "Güvenlik" },
  { key: "hukuk", label: "Hukuk" },
];

const TERMS = [
  {
    no: 1,
    title: "Tanımlar",
    group: "genel",
    items: [
      "Platform: Duyona mobil uygulaması ve tüm dijital hizmetleri",
      "Kullanıcı: Platforma kayıt olan veya kullanan kişi",
      "İçerik: Metin, ses, görsel, video, story, mesaj vb. tüm paylaşımlar",
      "Masa yöneticisi: Topluluk odalarını yöneten ve onay sürecinden geçen kullanıcı",
      "Hizmet: Platform tarafından sunulan tüm özellikler",
    ],
  },
  {
    no: 2,
    title: "Hizmetin Kapsamı",
    group: "hizmet",
    items: [
      "Duyona; gönderi, sesli içerik, görsel ve story paylaşımı, moderasyonlu topluluk odaları ve profil yönetimi hizmetleri sunar.",
      "Platform, bu hizmetleri değiştirme, geliştirme, durdurma veya kaldırma hakkını saklı tutar.",
    ],
  },
  {
    no: 3,
    title: "Üyelik ve Hesap",
    group: "genel",
    items: [
      "Kullanıcı, doğru ve güncel bilgi vermek zorundadır.",
      "Kullanıcıdan yalnızca hizmetin çalışması için gerekli bilgiler talep edilir.",
      "Kullanıcı hesap bilgilerini korumakla yükümlüdür.",
      "Hesap üzerinden yapılan işlemler kullanıcıya aittir.",
      "Aynı kullanıcı birden fazla sahte hesap açamaz.",
    ],
  },
  {
    no: 4,
    title: "Yaş Sınırı",
    group: "genel",
    items: [
      "Platformu kullanmak için minimum yaş 18'dir.",
      "Kullanıcı, bu şartı sağladığını beyan eder.",
    ],
  },
  {
    no: 5,
    title: "Kullanıcı Yükümlülükleri",
    group: "guvenlik",
    items: [
      "Kullanıcı hukuka uygun davranmak zorundadır.",
      "Başkalarının haklarını ihlal edemez.",
      "Platformu kötüye kullanamaz.",
    ],
  },
  {
    no: 6,
    title: "Yasaklı Davranışlar",
    group: "guvenlik",
    items: [
      "Taciz, tehdit ve zorbalık",
      "Cinsel içerik ve uygunsuz davranışlar",
      "Nefret söylemi",
      "Dolandırıcılık",
      "Spam",
      "Sahte kimlik kullanımı",
      "İzinsiz kayıt alma (ses/görüntü)",
      "Başkasının verilerini paylaşma",
      "Duyona, sakıncalı içerik ve kötü niyetli kullanıcı davranışlarına karşı sıfır tolerans politikası uygular.",
    ],
  },
  {
    no: 7,
    title: "İçerik Paylaşımı",
    group: "hizmet",
    items: [
      "Kullanıcı içeriklerinden kendisi sorumludur.",
      "İçerikler hukuka uygun olmalıdır.",
      "Platform içerikleri kaldırma hakkına sahiptir.",
      "Kullanıcı; gönderi, yorum, hikaye ve oda içeriğini şikayet etme, engelleme ve akıştan gizleme araçlarını kullanabileceğini kabul eder.",
    ],
  },
  {
    no: 8,
    title: "Rumuzlu İletişim",
    group: "hizmet",
    items: [
      "Kullanıcı rumuzlu iletişim risklerini kabul eder.",
      "Platform kullanıcı deneyimini garanti etmez.",
      "Kullanıcı davranışlarından kullanıcı sorumludur.",
    ],
  },
  {
    no: 9,
    title: "Sesli ve Görüntülü Görüşme",
    group: "hizmet",
    items: [
      "Görüşmeler kullanıcı onayı ile gerçekleşir.",
      "Platform iletişim içeriğinden sorumlu değildir.",
      "Teknik sorunlar yaşanabilir.",
    ],
  },
  {
    no: 10,
    title: "Psikolog Hizmetleri",
    group: "hukuk",
    items: [
      "Platform yalnızca aracıdır.",
      "Sağlık hizmeti sağlayıcısı değildir.",
      "Uzmanların görüşlerinden platform sorumlu değildir.",
      "Önemli: Bu hizmet tıbbi acil durum hizmeti değildir.",
    ],
  },
  {
    no: 11,
    title: "Ödeme ve Randevu",
    group: "hukuk",
    items: [
      "Ödemeler üçüncü taraf sistemlerle yapılabilir.",
      "İptal/iade kuralları ayrıca belirlenir.",
    ],
  },
  {
    no: 12,
    title: "Fikri Mülkiyet",
    group: "hukuk",
    items: [
      "Kullanıcı içerik sahibi olmaya devam eder.",
      "Platform kullanım lisansı alır.",
    ],
  },
  {
    no: 13,
    title: "Hesap Askıya Alma / Kapatma",
    group: "guvenlik",
    items: [
      "Platform; kural ihlali, şikayet veya güvenlik riski durumlarında hesabı kapatabilir.",
      "Şikayet edilen içerikler en geç 24 saat içinde incelenir; ihlal tespit edilirse içerik kaldırılır ve ilgili kullanıcı askıya alınabilir veya platformdan çıkarılabilir.",
    ],
  },
  {
    no: 14,
    title: "Topluluk Güvenliği ve Bildirim Kanalları",
    group: "guvenlik",
    items: [
      "Uygunsuz içerik veya kullanıcı davranışı, uygulama içindeki şikayet et, engelle ve gizle mekanizmalarıyla anında bildirilebilir.",
      "Kullanıcılar ayrıca info@duyona.com ve 0544 155 89 13 üzerinden doğrudan destek ekibine ulaşabilir.",
      "Güvenlik ve moderasyon talepleri öncelikli olarak ele alınır.",
    ],
  },
  {
    no: 15,
    title: "Platformun Sorumluluk Sınırı",
    group: "hukuk",
    items: [
      "Duyona; kullanıcı davranışlarından, içeriklerden, görüşmelerden ve teknik hatalardan sorumlu değildir.",
    ],
  },
  {
    no: 16,
    title: "Teknik Sorunlar",
    group: "hukuk",
    items: [
      "Kesinti olabilir.",
      "Veri kaybı yaşanabilir.",
      "Performans değişebilir.",
    ],
  },
  {
    no: 17,
    title: "Üçüncü Taraf Servisler",
    group: "hukuk",
    items: [
      "SMS servisleri",
      "Video altyapıları",
      "Sunucu servisleri",
      "Bu servislerden kaynaklı sorunlardan platform sorumlu değildir.",
    ],
  },
  {
    no: 18,
    title: "KVKK ve Gizlilik",
    group: "guvenlik",
    items: [
      "Kullanıcı verileri gizlilik politikasına göre işlenir.",
      "Kullanıcı KVKK haklarını kullanabilir.",
    ],
  },
  {
    no: 19,
    title: "Sözleşme Değişiklikleri",
    group: "hukuk",
    items: [
      "Platform sözleşmeyi değiştirebilir.",
    ],
  },
  {
    no: 20,
    title: "Uygulanacak Hukuk",
    group: "hukuk",
    items: [
      "Bu sözleşme Türkiye Cumhuriyeti hukukuna tabidir.",
    ],
  },
  {
    no: 21,
    title: "Yürürlük",
    group: "hukuk",
    items: [
      "Platformu kullanan herkes bu sözleşmeyi kabul etmiş sayılır.",
    ],
  },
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
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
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
