import { useQuery } from "@tanstack/react-query";
import TeamMemberCard from "../components/TeamMemberCard";
import { mergeStoryTeam } from "../src/lib/teamPresentation";
import { fetchPublicTeam } from "../src/services/siteContentService";
import { FEED } from "../src/theme/feed";
import AppHeader from "../components/AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Image, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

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
    title: "Tatil Köyü ve Rehabilitasyon Merkezi",
    text: "Doğayla iç içe, dinlenirken iyileşebileceğin bir tatil köyü ve rehabilitasyon merkezi kurmak.",
    done: false,
  },
];

function SectionTitle({ children }) {
  return <Text accessibilityRole="header" style={styles.sectionTitle}>{children}</Text>;
}

function Story() {
  const opening = STORY_CARDS[0];
  return (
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
  );
}

function StoryDetails() {
  return STORY_CARDS.slice(1).map(card => <View key={card.key} style={styles.section}>
    <SectionTitle>{card.title}</SectionTitle>
    {card.body && <Text style={styles.body}>{card.body}</Text>}
    {card.items?.map((item, index) => <View key={item} style={[styles.principle, index > 0 && styles.rule]}>
      <View style={styles.smallDash} />
      <Text style={styles.principleText}>{item}</Text>
    </View>)}
  </View>);
}

// El çizimi kalem çizgisi: satır başına hafif dalgalı, uçları taşan bir vuruş.
function penPath(width, height, seed) {
  const y = height * 0.62;
  const j = n => ((seed * 7 + n * 13) % 5) - 2;
  const x0 = -3, x1 = width + 4;
  const step = (x1 - x0) / 4;
  let d = `M ${x0} ${y + j(1)}`;
  for (let i = 1; i <= 4; i += 1) {
    d += ` Q ${x0 + step * (i - 0.5)} ${y + j(i * 2) * 1.6} ${x0 + step * i} ${y + j(i * 3)}`;
  }
  return d;
}

function PenStrike({ struck, style, children }) {
  const [lines, setLines] = useState([]);
  return <View>
    <Text style={[style, struck && styles.struckText]} onTextLayout={struck ? event => setLines(event.nativeEvent.lines) : undefined}>{children}</Text>
    {struck && lines.length > 0 ? <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      {lines.map((line, index) => <Path key={index} d={penPath(line.width, line.height, index + 1).replace(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g, (_, x, y) => `${Number(x) + line.x} ${Number(y) + line.y}`)}
        stroke={PRIMARY} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.85} />)}
    </Svg> : null}
  </View>;
}

function Goals() {
  const doneCount = GOALS.filter(goal => goal.done).length;
  return <View style={styles.section}>
    <SectionTitle>Hedeflerimiz</SectionTitle>
    <Text style={styles.sectionSubtitle}>{`${GOALS.length} adımın ${doneCount}'i tamamlandı, yolculuk sürüyor.`}</Text>
    {GOALS.map((goal, index) => <View key={goal.no} style={[styles.goalCard, goal.done && styles.goalCardDone]}>
      <View style={styles.goalRail}>
        <View style={[styles.goalBadge, goal.done && styles.goalBadgeDone]}>
          {goal.done
            ? <Ionicons name="checkmark" size={17} color="#FFFFFF" />
            : <Text style={styles.goalBadgeText}>{goal.no}</Text>}
        </View>
        {index < GOALS.length - 1 ? <View style={styles.goalConnector} /> : null}
      </View>
      <View style={styles.flex}>
        <PenStrike struck={goal.done} style={styles.rowTitle}>{goal.title}</PenStrike>
        <Text style={styles.description}>{goal.text}</Text>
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
  const { data } = useQuery({ queryKey: ["public-story-team"], queryFn: fetchPublicTeam, staleTime: 15 * 60 * 1000, retry: 1 });
  const members = mergeStoryTeam(data);
  return <View style={styles.section}>
    <SectionTitle>Ekibimiz</SectionTitle>
    <View style={styles.teamList}>
      {members.map(member => <TeamMemberCard key={member.id} member={member} />)}
    </View>
  </View>;
}


export default function DiscoverUpdatesScreen() {
  const insets = useSafeAreaInsets();
  return <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
    <AppHeader
      title="Hikâyemiz"
      variant="standard"
      showBack
      onBackPress={() => router.back()}
    />
    <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false}
      contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
      <Story />
      <Team />
      <StoryDetails />
      <Goals />
      <Investment />
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingHorizontal: FEED.space.lg },
  intro: { paddingTop: 20, paddingBottom: 24 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 18 },
  brandMark: { width: 32, height: 32 },
  brandName: { fontFamily: "TanPearl", fontSize: 20, color: PRIMARY, paddingRight: 5, paddingVertical: 3 },
  statement: { fontFamily: SERIF, fontSize: 23, lineHeight: 32, letterSpacing: -0.5, color: INK },
  accentRule: { width: 34, height: 2, backgroundColor: PRIMARY, marginTop: 18, marginBottom: 20 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE, paddingVertical: 22 },
  sectionTitle: { fontSize: 17, lineHeight: 24, fontWeight: "600", letterSpacing: -0.3, color: INK, marginBottom: 14 },
  sectionSubtitle: { fontSize: 13, lineHeight: 20, color: MUTED, marginTop: -7, marginBottom: 22 },
  body: { fontSize: 14, lineHeight: 23, color: "#565B56" },
  principle: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 11 },
  smallDash: { width: 8, height: 1, backgroundColor: PRIMARY, marginTop: 11 },
  principleText: { flex: 1, fontSize: 14, lineHeight: 22, color: "#444A45" },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE },
  flex: { flex: 1, minWidth: 0 },
  goalCard: { flexDirection: "row", gap: 14, padding: 16, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: LINE, backgroundColor: "#FFFEFC", marginBottom: 12 },
  goalCardDone: { backgroundColor: "#FBF3EC", borderColor: "#EBD3C4" },
  goalRail: { alignItems: "center", width: 34 },
  goalBadge: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: PRIMARY, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" },
  goalBadgeDone: { backgroundColor: PRIMARY },
  goalBadgeText: { fontFamily: SERIF, fontSize: 14, color: PRIMARY },
  goalConnector: { position: "absolute", top: 40, bottom: -34, width: 0, borderLeftWidth: 1.5, borderLeftColor: LINE, borderStyle: "dashed" },
  struckText: { opacity: 0.6 },
  rowTitle: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: INK },
  description: { fontSize: 13, lineHeight: 21, color: MUTED, marginTop: 5 },
  investment: { padding: 16, marginTop: 4, marginBottom: 22, backgroundColor: "#F8F3EE", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E8DED5", borderRadius: 16 },
  eyebrow: { fontSize: 10, fontWeight: "600", letterSpacing: 1.5, color: PRIMARY, marginBottom: 18 },
  investmentTitle: { fontFamily: SERIF, fontSize: 21, lineHeight: 29, letterSpacing: -0.3, color: INK, marginBottom: 16 },
  metrics: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#DCD8D1", marginTop: 25, paddingTop: 22 },
  metric: { flex: 1, paddingHorizontal: 8 },
  metricDivider: { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: "#DCD8D1" },
  metricValue: { fontFamily: SERIF, fontSize: 22, color: PRIMARY, marginBottom: 7 },
  metricLabel: { fontSize: 11, lineHeight: 17, color: "#666A63" },
  projection: { marginBottom: 20 },
  projectionRow: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 10 },
  year: { fontSize: 12, color: MUTED, width: 40 },
  users: { fontSize: 13, color: INK, flexGrow: 1 },
  income: { fontSize: 13, fontWeight: "600", color: PRIMARY, fontVariant: ["tabular-nums"] },
  track: { height: 3, backgroundColor: "#EEECE8", overflow: "hidden" },
  bar: { height: "100%", backgroundColor: PRIMARY },
  teamList: { gap: 10 },
});
