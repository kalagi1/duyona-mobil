import AppHeader from "../components/AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Image, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";
const INK = "#242725";
const MUTED = "#70746F";
const LINE = "#E9E9E5";
const SERIF = Platform.select({ ios: "Georgia", android: "serif", default: "serif" });

const STORY_CARDS = [
  {
    key: "who",
    backgroundColor: PRIMARY,
    dark: true,
    title: "Biz Kimiz?",
    body:
      "Duyona, psikolojik desteğin bir lüks değil, bir ihtiyaç olduğunu bilen bir ekip tarafından kuruldu. Maddi gücü olmayan, kendini yalnız hisseden herkes için bir nefes alanı oluşturmak istedik.",
    emphasis: '"Biz bir uygulama değiliz. Biz bir umut, bir adım, bir omuzuz."',
  },
  {
    key: "what",
    backgroundColor: "#FFFFFF",
    title: "Ne yapıyoruz?",
    bulletMode: "check",
    items: [
      "Topluluk paylaşımlarıyla yalnız olmadığını hatırlatıyoruz",
      "Duygularını ifade edebileceğin güvenli alanlar sunuyoruz",
      "Empa ile günün her anında yanında bir dost sunuyoruz",
      "İyi oluşa önem veren insanları bir araya getirerek bir iyilik ağı kuruyoruz",
    ],
  },
  {
    key: "beliefs",
    backgroundColor: "#FFFFFF",
    title: "Neye inanıyoruz?",
    bulletMode: "heart",
    items: [
      "Psikolojik destek, tatil gibi lüks olmamalı",
      "İnsan, sadece maddi değil manevi olarak da desteklenmeli",
      "Empati, paylaşım ve anlayış bir topluluğu iyileştirir",
      '"Bir hiç" olmadığını hissettirmek bile, en büyük adımdır',
    ],
  },
  {
    key: "why",
    backgroundColor: "#FFF4EC",
    title: "Neden Duyona?",
    body:
      'Çünkü bazen bir paylaşım, bir düşünce ya da küçük bir destek "yalnız değilsin" demek için yeterlidir.\n\nDuyona, kendini daha iyi hissetmen için burada. Üstelik tamamen ücretsiz.',
  },
];

const GOALS = [
  {
    no: "01",
    title: "Uygulamayı Yayınlamak",
    text: "Duyona'yı App Store ve Google Play'de herkesin erişimine açmak.",
    done: true,
  },
  {
    no: "02",
    title: "Duyona Derneği Açmak",
    text: "Ruh sağlığını toplumsal bir mesele olarak ele alan resmi bir dernek kurmak.",
    done: false,
  },
  {
    no: "03",
    title: "Doğa İçinde Dinlenme Köyü",
    text: "Doğayla iç içe, kendine alan açabileceğin bir yaşam ve dinlenme alanı kurmak.",
    done: false,
  },
];

const TEAM = [
  {
    name: "Umut Berk Doğru",
    role: "Kurucu",
    text: "Ürün vizyonu, topluluk tasarımı ve strateji",
    color: PRIMARY,
    initials: "UB",
  },
  {
    name: "Jungle Software",
    role: "Yazılım",
    text: "Yazılım mimarisi, uygulama geliştirme ve altyapı",
    color: "#7C3AED",
    initials: "JS",
  },
  {
    name: "Psk. Sezer Düşgün",
    role: "Masa Yöneticisi Eğitmeni",
    text: "Operasyon, eğitim süreçleri ve topluluk yönetimi",
    color: "#0891B2",
    initials: "SD",
  },
  {
    name: "Sedanur Doğru",
    role: "Sosyal Medya ve Çekim",
    text: "İçerik üretimi, sosyal medya yönetimi ve görsel çekim",
    color: "#EC4899",
    initials: "SD",
  },
  {
    name: "Furkan Tosun",
    role: "Sosyal Medya ve Çekim",
    text: "Video prodüksiyon, kurgu ve dijital içerik stratejisi",
    color: "#F59E0B",
    initials: "FT",
  },
];

const PLANNED_EVENTS = [
  {
    year: "2027",
    day: "🌿",
    title: "Topluluk Buluşmaları",
    time: "Yıl boyunca, şehir şehir",
    location: "Türkiye",
  },
];

function SectionTitle({ children }) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

function Story() {
  const opening = STORY_CARDS[0];
  return <>
    <View style={styles.intro}>
      <View style={styles.brand}>
        <Image source={require("../../image.png")} style={styles.brandMark} resizeMode="contain" />
        <Text allowFontScaling={false} style={styles.brandName}>Duyona</Text>
      </View>
      <Text style={styles.statement}>{opening.emphasis}</Text>
      <View style={styles.accentRule} />
      <SectionTitle>{opening.title}</SectionTitle>
      <Text style={styles.body}>{opening.body}</Text>
    </View>
    {STORY_CARDS.slice(1).map(card => <View key={card.key} style={styles.section}>
      <SectionTitle>{card.title}</SectionTitle>
      {card.body && <Text style={styles.body}>{card.body}</Text>}
      {card.items?.map((item, index) => <View key={item} style={[styles.principle, index > 0 && styles.rule]}>
        <View style={styles.smallDash} />
        <Text style={styles.principleText}>{item}</Text>
      </View>)}
    </View>)}
  </>;
}

function Goals() {
  return <View style={styles.section}>
    <SectionTitle>Hedeflerimiz</SectionTitle>
    {GOALS.map(goal => <View key={goal.no} style={styles.goalRow}>
      <Text style={styles.goalNumber}>{goal.no}</Text>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{goal.title}</Text>
        <Text style={styles.description}>{goal.text}</Text>
        {goal.done && <View style={styles.completed}>
          <Ionicons name="checkmark" size={14} color={PRIMARY} />
          <Text style={styles.completedText}>TAMAMLANDI</Text>
        </View>}
      </View>
    </View>)}
  </View>;
}

function Investment() {
  const projections = [
    { year: "Yıl 1", users: "50.000", income: "₺800K", width: "15%" },
    { year: "Yıl 3", users: "500.000", income: "₺12M", width: "55%" },
    { year: "Yıl 5", users: "2.000.000", income: "₺75M", width: "100%" },
  ];
  return <>
    <View style={styles.investment}>
      <Text style={styles.eyebrow}>YATIRIM FIRSATI</Text>
      <Text accessibilityRole="header" style={styles.investmentTitle}>{"Türkiye'nin ruh sağlığı krizi büyüyor. Duyona çözümü hazır."}</Text>
      <Text style={styles.body}>{"Her 3 Türk'ten 1'i psikolojik destek ihtiyacı duyuyor. Yalnızca %8'i profesyonel yardım alabiliyor. Bu uçurum, Duyona'nın fırsatıdır."}</Text>
      <View style={styles.metrics}>
        {[
          ["25M+", "Potansiyel\nKullanıcı"],
          ["$17B", "Global Pazar\n(2030)"],
          ["%193", "Sektör\nBüyümesi"],
        ].map(([value, label], index) => <View key={value} style={[styles.metric, index > 0 && styles.metricDivider]}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.metricValue}>{value}</Text>
          <Text style={styles.metricLabel}>{label}</Text>
        </View>)}
      </View>
    </View>
    <View style={styles.section}>
      <SectionTitle>Büyüme Projeksiyonu</SectionTitle>
      <Text style={styles.sectionSubtitle}>Hedef kullanıcı sayısı ve gelir görünümü</Text>
      {projections.map(item => <View key={item.year} style={styles.projection}>
        <View style={styles.projectionRow}>
          <Text style={styles.year}>{item.year}</Text>
          <Text style={styles.users}>{item.users} kullanıcı</Text>
          <Text style={styles.income}>{item.income}</Text>
        </View>
        <View style={styles.track}><View style={[styles.bar, { width: item.width }]} /></View>
      </View>)}
    </View>
  </>;
}

function Team() {
  return <View style={styles.section}>
    <SectionTitle>Kurucu Ekip</SectionTitle>
    {TEAM.map((member, index) => <View key={member.name} style={[styles.teamRow, index > 0 && styles.rule]}>
      <View style={styles.avatar}><Text style={styles.initials}>{member.initials}</Text></View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{member.name}</Text>
        <Text style={styles.role}>{member.role}</Text>
        <Text style={styles.description}>{member.text}</Text>
      </View>
    </View>)}
  </View>;
}

function Events() {
  return <View style={styles.section}>
    <SectionTitle>Planlanan Etkinlikler</SectionTitle>
    {PLANNED_EVENTS.map(event => <View key={event.title} style={styles.event}>
      <View style={styles.eventDate}>
        <Text style={styles.eventYear}>{event.year}</Text>
        <Text style={styles.eventDay}>{event.day}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{event.title}</Text>
        <Text style={styles.description}>{event.time}</Text>
        <Text style={styles.eventLocation}>{event.location}</Text>
      </View>
    </View>)}
  </View>;
}

export default function DiscoverUpdatesScreen() {
  return <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
    <AppHeader
      title="Hikâyemiz"
      variant="standard"
      showBack
      onBackPress={() => router.back()}
    />
    <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
      contentContainerStyle={styles.content}>
      <Story />
      <Goals />
      <Investment />
      <Team />
      <Events />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { width: "100%", maxWidth: 660, alignSelf: "center", paddingHorizontal: 24 },
  intro: { paddingTop: 28, paddingBottom: 30 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 26 },
  brandMark: { width: 36, height: 36 },
  brandName: { fontFamily: "TanPearl", fontSize: 22, color: PRIMARY, paddingRight: 5, paddingVertical: 3 },
  statement: { fontFamily: SERIF, fontSize: 29, lineHeight: 39, letterSpacing: -0.8, color: INK },
  accentRule: { width: 34, height: 2, backgroundColor: PRIMARY, marginTop: 26, marginBottom: 28 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, paddingVertical: 28 },
  sectionTitle: { fontSize: 19, lineHeight: 26, fontWeight: "600", letterSpacing: -0.4, color: INK, marginBottom: 14 },
  sectionSubtitle: { fontSize: 13, lineHeight: 20, color: MUTED, marginTop: -7, marginBottom: 22 },
  body: { fontSize: 15, lineHeight: 25, color: "#565B56" },
  principle: { flexDirection: "row", alignItems: "flex-start", gap: 13, paddingVertical: 13 },
  smallDash: { width: 12, height: 1, backgroundColor: PRIMARY, marginTop: 12 },
  principleText: { flex: 1, fontSize: 15, lineHeight: 24, color: "#444A45" },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE },
  flex: { flex: 1, minWidth: 0 },
  goalRow: { flexDirection: "row", gap: 18, paddingVertical: 14 },
  goalNumber: { width: 30, fontFamily: SERIF, fontSize: 25, color: PRIMARY, lineHeight: 28 },
  rowTitle: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: INK },
  description: { fontSize: 13, lineHeight: 21, color: MUTED, marginTop: 5 },
  completed: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 8 },
  completedText: { fontSize: 10, letterSpacing: 0.6, fontWeight: "600", color: PRIMARY },
  investment: { padding: 22, marginHorizontal: -8, marginTop: 4, marginBottom: 28, backgroundColor: "#F6F3EF", borderRadius: 4 },
  eyebrow: { fontSize: 10, fontWeight: "600", letterSpacing: 1.5, color: PRIMARY, marginBottom: 18 },
  investmentTitle: { fontFamily: SERIF, fontSize: 25, lineHeight: 34, letterSpacing: -0.5, color: INK, marginBottom: 16 },
  metrics: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#DCD8D1", marginTop: 25, paddingTop: 22 },
  metric: { flex: 1, paddingHorizontal: 8 },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: "#DCD8D1" },
  metricValue: { fontFamily: SERIF, fontSize: 26, color: PRIMARY, marginBottom: 7 },
  metricLabel: { fontSize: 11, lineHeight: 17, color: "#666A63" },
  projection: { marginBottom: 20 },
  projectionRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 10 },
  year: { fontSize: 12, color: MUTED, width: 40 },
  users: { fontSize: 13, color: INK, flexGrow: 1 },
  income: { fontSize: 13, fontWeight: "600", color: PRIMARY, fontVariant: ["tabular-nums"] },
  track: { height: 3, backgroundColor: "#EEECE8", overflow: "hidden" },
  bar: { height: "100%", backgroundColor: PRIMARY },
  teamRow: { flexDirection: "row", alignItems: "flex-start", gap: 14, paddingVertical: 18 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#F4F1ED", alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: SERIF, fontSize: 15, color: PRIMARY },
  role: { fontSize: 12, lineHeight: 19, color: PRIMARY, marginTop: 2 },
  event: { flexDirection: "row", gap: 18, paddingTop: 8 },
  eventDate: { width: 64, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: LINE, paddingRight: 12 },
  eventYear: { fontFamily: SERIF, fontSize: 24, color: PRIMARY },
  eventDay: { fontSize: 18, marginTop: 8 },
  eventLocation: { fontSize: 12, lineHeight: 20, color: PRIMARY, marginTop: 5 },
});
