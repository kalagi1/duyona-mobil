import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BG = "#F6F7F9";
const PRIMARY = "#A34A38";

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

function StoryPager() {
  const { width } = useWindowDimensions();
  const cardWidth = width - 32;
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <View style={styles.storySection}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(event) => {
          const nextIndex = Math.round(event.nativeEvent.contentOffset.x / cardWidth);
          if (nextIndex !== activeIndex) {
            setActiveIndex(nextIndex);
          }
        }}
      >
        {STORY_CARDS.map((card) => (
          <View
            key={card.key}
            style={[
              styles.storyCard,
              {
                width: cardWidth,
                backgroundColor: card.backgroundColor,
                shadowOpacity: card.dark ? 0 : 0.06,
                elevation: card.dark ? 0 : 2,
                borderWidth: card.key === "why" ? 1 : 0,
                borderColor: card.key === "why" ? "#FFD6BA" : "transparent",
              },
            ]}
          >
            <Text style={[styles.storyCardTitle, card.dark && styles.storyCardTitleDark]}>{card.title}</Text>
            {card.body ? (
              <Text style={[styles.storyCardBody, card.dark && styles.storyCardBodyDark]}>{card.body}</Text>
            ) : null}
            {card.emphasis ? (
              <Text style={styles.storyCardEmphasis}>{card.emphasis}</Text>
            ) : null}
            {card.items ? (
              <View style={styles.storyList}>
                {card.items.map((item) => (
                  <View key={item} style={styles.storyListRow}>
                    {card.bulletMode === "heart" ? (
                      <MaterialIcons name="favorite" size={14} color={PRIMARY} style={styles.storyListHeart} />
                    ) : (
                      <View style={styles.storyListCheckWrap}>
                        <MaterialIcons name="check" size={13} color={PRIMARY} />
                      </View>
                    )}
                    <Text style={styles.storyListText}>{item}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <View style={styles.dotsRow}>
        {STORY_CARDS.map((card, index) => (
          <View
            key={card.key}
            style={[
              styles.dot,
              activeIndex === index && styles.dotActive,
            ]}
          />
        ))}
      </View>
    </View>
  );
}

function GoalsTimeline() {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Hedeflerimiz</Text>
      {GOALS.map((goal, index) => (
        <View key={goal.no} style={styles.goalRow}>
          <View style={styles.goalRail}>
            <View style={[styles.goalBadge, goal.done ? styles.goalBadgeDone : styles.goalBadgePending]}>
              {goal.done ? (
                <MaterialIcons name="check" size={18} color="#FFFFFF" />
              ) : (
                <Text style={styles.goalNo}>{goal.no}</Text>
              )}
            </View>
            {index < GOALS.length - 1 ? (
              <View style={[styles.goalLine, goal.done ? styles.goalLineDone : null]} />
            ) : null}
          </View>

          <View style={[styles.goalCard, goal.done && styles.goalCardDone]}>
            <View style={styles.goalCardHeader}>
              <Text style={[styles.goalCardTitle, goal.done && styles.goalCardTitleDone]}>{goal.title}</Text>
              {goal.done ? (
                <View style={styles.goalDoneBadge}>
                  <Text style={styles.goalDoneBadgeText}>TAMAMLANDI</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.goalCardText, goal.done && styles.goalCardTextDone]}>{goal.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function GrowthProjection() {
  const projections = [
    { year: "Yıl 1", users: "50.000", income: "₺800K", width: "15%", color: `${PRIMARY}99` },
    { year: "Yıl 3", users: "500.000", income: "₺12M", width: "55%", color: `${PRIMARY}CC` },
    { year: "Yıl 5", users: "2.000.000", income: "₺75M", width: "100%", color: PRIMARY },
  ];

  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricTitle}>Büyüme Projeksiyonu</Text>
      <Text style={styles.metricSubtitle}>Hedef kullanıcı sayısı ve gelir görünümü</Text>
      {projections.map((item) => (
        <View key={item.year} style={styles.progressBlock}>
          <View style={styles.progressHeader}>
            <View style={styles.progressHeaderLeft}>
              <Text style={styles.progressYear}>{item.year}</Text>
              <Text style={styles.progressUsers}>{item.users} kullanıcı</Text>
            </View>
            <Text style={[styles.progressIncome, item.color === PRIMARY && styles.progressIncomePrimary]}>
              {item.income}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressBar, { width: item.width, backgroundColor: item.color }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

function TeamCard() {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricTitle}>Kurucu Ekip</Text>
      {TEAM.map((member, index) => (
        <View key={member.name} style={[styles.teamRow, index < TEAM.length - 1 && styles.teamRowGap]}>
          <View style={[styles.teamAvatar, { backgroundColor: `${member.color}18`, borderColor: `${member.color}33` }]}>
            <Text style={[styles.teamAvatarText, { color: member.color }]}>{member.initials}</Text>
          </View>
          <View style={styles.teamBody}>
            <View style={styles.teamHeader}>
              <Text style={styles.teamName}>{member.name}</Text>
              <View style={[styles.teamRoleBadge, { backgroundColor: `${member.color}14` }]}>
                <Text style={[styles.teamRoleText, { color: member.color }]}>{member.role}</Text>
              </View>
            </View>
            <Text style={styles.teamDesc}>{member.text}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function PlannedEventsCard() {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Planlanan Etkinlikler</Text>
      {PLANNED_EVENTS.map((event) => (
        <View key={`${event.year}-${event.title}`} style={styles.eventCard}>
          <View style={styles.eventBadge}>
            <Text style={styles.eventBadgeYear}>{event.year}</Text>
            <Text style={styles.eventBadgeDay}>{event.day}</Text>
          </View>
          <View style={styles.eventBody}>
            <Text style={styles.eventTitle}>{event.title}</Text>
            <View style={styles.eventMetaRow}>
              <MaterialIcons name="schedule" size={12} color="#94A3B8" />
              <Text style={styles.eventMetaText}>{event.time}</Text>
              <Text style={styles.eventMetaDivider}>·</Text>
              <MaterialIcons name="location-on" size={12} color="#94A3B8" />
              <Text style={styles.eventMetaText}>{event.location}</Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function DiscoverUpdatesScreen() {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, tension: 90, friction: 13, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.8}>
            <MaterialIcons name="arrow-back" size={22} color="#1E293B" />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={styles.headerTitle}>Hikayemiz</Text>
          </View>
          <Image
            source={require("../../assets/images/logo-duyona.png")}
            style={styles.headerLogo}
            resizeMode="contain"
          />
        </View>

        <Animated.ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
        >
          <StoryPager />
          <GoalsTimeline />

          <View style={styles.investCard}>
            <View style={styles.investBubbleLarge} />
            <View style={styles.investBubbleSmall} />
            <View style={styles.investStatusRow}>
              <View style={styles.investStatusDot} />
              <Text style={styles.investStatusText}>YATIRIM FIRSATI</Text>
            </View>
            <Text style={styles.investTitle}>
              {"Türkiye'nin ruh sağlığı krizi büyüyor. Duyona çözümü hazır."}
            </Text>
            <Text style={styles.investBody}>
              {"Her 3 Türk'ten 1'i psikolojik destek ihtiyacı duyuyor. Yalnızca %8'i profesyonel yardım alabiliyor. Bu uçurum, Duyona'nın fırsatıdır."}
            </Text>
          </View>

          <View style={styles.marketRow}>
            <View style={styles.marketPrimaryCard}>
              <Text style={styles.marketPrimaryValue}>25M+</Text>
              <Text style={styles.marketPrimaryLabel}>Potansiyel{"\n"}Kullanıcı</Text>
            </View>
            <View style={styles.marketSideColumn}>
              <View style={styles.marketSideCard}>
                <Text style={styles.marketSideValue}>$17B</Text>
                <Text style={styles.marketSideLabel}>Global Pazar{"\n"}(2030)</Text>
              </View>
              <View style={styles.marketSideCard}>
                <Text style={[styles.marketSideValue, { color: "#059669" }]}>%193</Text>
                <Text style={styles.marketSideLabel}>Sektör{"\n"}Büyümesi</Text>
              </View>
            </View>
          </View>

          <GrowthProjection />
          <TeamCard />
          <PlannedEventsCard />
        </Animated.ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  headerCenter: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#1E293B",
    letterSpacing: -0.5,
  },
  headerLogo: {
    width: 28,
    height: 28,
    marginLeft: "auto",
    tintColor: PRIMARY,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  storySection: {
    marginBottom: 24,
  },
  storyCard: {
    borderRadius: 20,
    padding: 22,
    marginRight: 0,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
  },
  storyCardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 16,
    letterSpacing: -0.3,
  },
  storyCardTitleDark: {
    color: "#FFFFFF",
  },
  storyCardBody: {
    fontSize: 13,
    lineHeight: 21,
    color: "#475569",
  },
  storyCardBodyDark: {
    color: "rgba(255,255,255,0.9)",
  },
  storyCardEmphasis: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 14,
    lineHeight: 21,
    fontStyle: "italic",
  },
  storyList: {
    gap: 12,
  },
  storyListRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  storyListCheckWrap: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  storyListHeart: {
    marginTop: 3,
  },
  storyListText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: "#475569",
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: `${PRIMARY}35`,
  },
  dotActive: {
    width: 20,
    backgroundColor: PRIMARY,
  },
  section: {
    marginBottom: 22,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 14,
    letterSpacing: -0.3,
  },
  goalRow: {
    flexDirection: "row",
    gap: 14,
    marginBottom: 12,
  },
  goalRail: {
    alignItems: "center",
    width: 36,
  },
  goalBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  goalBadgeDone: {
    backgroundColor: PRIMARY,
  },
  goalBadgePending: {
    backgroundColor: "#F1F5F9",
    borderWidth: 2,
    borderColor: "#E2E8F0",
    borderStyle: "dashed",
  },
  goalNo: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94A3B8",
  },
  goalLine: {
    width: 2,
    flex: 1,
    backgroundColor: "#E2E8F0",
    marginTop: 6,
  },
  goalLineDone: {
    backgroundColor: `${PRIMARY}40`,
  },
  goalCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  goalCardDone: {
    opacity: 0.85,
  },
  goalCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  goalCardTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: "#1E293B",
  },
  goalCardTitleDone: {
    color: "#94A3B8",
    textDecorationLine: "line-through",
  },
  goalDoneBadge: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  goalDoneBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#059669",
  },
  goalCardText: {
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
  },
  goalCardTextDone: {
    color: "#CBD5E1",
    textDecorationLine: "line-through",
  },
  investCard: {
    backgroundColor: "#0F172A",
    borderRadius: 22,
    padding: 24,
    marginBottom: 12,
    overflow: "hidden",
  },
  investBubbleLarge: {
    position: "absolute",
    top: -40,
    right: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: `${PRIMARY}20`,
  },
  investBubbleSmall: {
    position: "absolute",
    bottom: -30,
    left: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#A34A3815",
  },
  investStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  investStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#22C55E",
  },
  investStatusText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 2,
  },
  investTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: "#FFFFFF",
    lineHeight: 30,
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  investBody: {
    fontSize: 13,
    color: "#94A3B8",
    lineHeight: 20,
  },
  marketRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
  },
  marketPrimaryCard: {
    flex: 1,
    backgroundColor: PRIMARY,
    borderRadius: 18,
    padding: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  marketPrimaryValue: {
    fontSize: 28,
    fontWeight: "900",
    color: "#FFFFFF",
    letterSpacing: -1,
  },
  marketPrimaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.75)",
    marginTop: 4,
    textAlign: "center",
    lineHeight: 16,
  },
  marketSideColumn: {
    flex: 1,
    gap: 10,
  },
  marketSideCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  marketSideValue: {
    fontSize: 20,
    fontWeight: "900",
    color: "#1E293B",
    letterSpacing: -0.5,
  },
  marketSideLabel: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    textAlign: "center",
    marginTop: 2,
    lineHeight: 14,
  },
  metricCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  metricTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  metricSubtitle: {
    fontSize: 11,
    color: "#94A3B8",
    marginBottom: 18,
  },
  progressBlock: {
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  progressHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progressYear: {
    fontSize: 12,
    fontWeight: "800",
    color: "#1E293B",
  },
  progressUsers: {
    fontSize: 12,
    color: "#64748B",
  },
  progressIncome: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  progressIncomePrimary: {
    color: PRIMARY,
  },
  progressTrack: {
    height: 8,
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    borderRadius: 4,
  },
  compareHeaderRow: {
    flexDirection: "row",
    marginBottom: 10,
  },
  compareHeaderCell: {
    flex: 1,
    alignItems: "center",
  },
  compareHeaderText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
    textAlign: "center",
  },
  compareHeaderTextPrimary: {
    color: PRIMARY,
  },
  compareRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  compareLabelCell: {
    flex: 2,
  },
  compareLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  compareValueCell: {
    flex: 1,
    alignItems: "center",
  },
  teamRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  teamRowGap: {
    marginBottom: 16,
  },
  teamAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
  },
  teamAvatarText: {
    fontSize: 14,
    fontWeight: "800",
  },
  teamBody: {
    flex: 1,
  },
  teamHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  teamName: {
    fontSize: 14,
    fontWeight: "800",
    color: "#1E293B",
    flexShrink: 1,
  },
  teamRoleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  teamRoleText: {
    fontSize: 10,
    fontWeight: "700",
  },
  teamDesc: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
    lineHeight: 17,
  },
  eventCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  eventBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  eventBadgeYear: {
    fontSize: 9,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.5,
  },
  eventBadgeDay: {
    fontSize: 18,
    fontWeight: "800",
    color: "#475569",
    lineHeight: 21,
  },
  eventBody: {
    flex: 1,
  },
  eventTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },
  eventMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  eventMetaText: {
    fontSize: 11,
    color: "#64748B",
  },
  eventMetaDivider: {
    color: "#CBD5E1",
  },
});
