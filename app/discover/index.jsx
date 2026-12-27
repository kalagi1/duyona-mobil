import { useState } from "react";
import MainTabRedirect from "../components/MainTabRedirect";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { profileQueryOptions } from "../src/services/queryOptions";
import { discoverLayout } from "../src/lib/discoverLayout";
import { floatingNavigationLayout } from "../src/lib/floatingNavigationLayout";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { SEARCH_ACTION_STYLE, SEARCH_COLORS, SEARCH_FIELD_STYLE } from "../src/theme/search";

const PRIMARY = "#A34A38";
// Kisa ekranda baslik da daralir; yalnizca pencere boyuna bakar ki olcum kendini degistirmesin.
const SHORT_WINDOW = 720;
const HEADER_HEIGHT = 89, SHORT_HEADER_HEIGHT = 73;
const DISCOVER_CARDS = [
  {
    id: "games", title: "Oyunlar", subtitle: "Zihnine küçük bir mola.",
    icon: "game-controller-outline", route: "/games",
    colors: ["#F0ECE6", "#E7DED3"], accent: "#89674D", tag: "BİR MOLA VER",
  },
  {
    id: "quotes", title: "Günün Sözü", subtitle: "Bir cümle, yeni bir bakış.",
    icon: "chatbox-ellipses-outline", route: "/discover/quotes",
    colors: ["#F5EBE8", "#EFDFDB"], accent: "#9C625A", tag: "İLHAM BUL",
  },
];

export default function DiscoverScreen({ embedded = false } = {}) {
  return embedded ? <DiscoverScreenContent embedded /> : <MainTabRedirect tab="Discover" />;
}

function DiscoverScreenContent({ embedded = false }) {
  const params = useLocalSearchParams();
  const { data: profile } = useQuery(profileQueryOptions());
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [viewport, setViewport] = useState(0);
  const shortWindow = height < SHORT_WINDOW;
  // Alt menunun ustunde 12 birim pay birakir.
  const bottomSpace = embedded
    ? floatingNavigationLayout({ width, bottomInset: insets.bottom, platform: Platform.OS, hasBottomBar: true }).buttonBottom
    : 28;
  // Ilk cizimde pencereden tahmin edilir, sonra gercek alan olculur.
  const visible = viewport || height - insets.top - (shortWindow ? SHORT_HEADER_HEIGHT : HEADER_HEIGHT);
  const fit = discoverLayout({ room: visible - bottomSpace, fontScale });
  if (params.hashtag) return <Redirect href={{ pathname: "/discover/search", params: { hashtag: params.hashtag } }} />;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={[styles.header, shortWindow && styles.headerShort]}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>KENDİNE BİR ALAN AÇ</Text>
          <Text style={styles.heading}>Keşfet<Text style={styles.headingDot}>.</Text></Text>
        </View>
        <AvatarWithFallback
          uri={resolveMediaUrl(profile?.profile_image || profile?.avatar_url)}
          label={profile?.name || profile?.username}
          style={styles.profileAvatar}
          fallbackStyle={{ backgroundColor: "#F0E2D7" }}
        />
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        automaticallyAdjustsScrollIndicatorInsets={false}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        onLayout={event => setViewport(Math.floor(event.nativeEvent.layout.height))}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomSpace }]}
      >
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Kişi, uzman veya hashtag ara"
          activeOpacity={0.75} onPress={() => router.push("/discover/search")} style={[styles.searchEntry, { minHeight: fit.search.height, marginBottom: fit.search.gap }]}
        >
          <Ionicons name="search-outline" size={21} color={PRIMARY} />
          <Text numberOfLines={1} style={styles.searchPlaceholder}>Kişi, uzman veya #hashtag ara</Text>
          <View style={styles.searchArrow}><Ionicons name="arrow-forward" size={16} color={PRIMARY} /></View>
        </TouchableOpacity>

        <View style={[styles.sectionHeading, { height: fit.section.height, marginBottom: fit.section.gap }]}>
          <Text style={[styles.sectionTitle, { fontSize: fit.section.title }]}>İyi gelen keşifler</Text>
          <View style={styles.sectionMark}><Ionicons name="sparkles-outline" size={17} color={PRIMARY} /></View>
        </View>

        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="En Çok Beğenilenler, Popüler Gönderiler"
          activeOpacity={0.88} onPress={() => router.push("/discover/liked")} style={[styles.popularCard, { minHeight: fit.popular.height, maxHeight: fit.popular.height + 30, padding: fit.popular.padding }]}
        >
          <LinearGradient colors={["#F5E9DC", "#EBD6C0"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View pointerEvents="none" style={styles.popularCircle} />
          <View style={styles.popularIcon}><Ionicons name="heart" size={25} color={PRIMARY} /></View>
          <View style={[styles.popularCopy, { gap: fit.popular.gap }]}>
            <Text style={styles.popularTag}>TOPLULUĞUN SEVDİKLERİ</Text>
            <Text style={styles.popularTitle}>En Çok Beğenilenler</Text>
            <Text style={styles.popularSubtitle}>Sana da iyi gelecek paylaşımları keşfet.</Text>
          </View>
          <Ionicons name="arrow-forward" size={21} color={PRIMARY} />
        </TouchableOpacity>

        <View style={[styles.cardGrid, { marginTop: fit.gap, maxHeight: fit.card.height + 50 }]}>
          {DISCOVER_CARDS.map(card => (
            <TouchableOpacity
              key={card.id} accessibilityRole="button" accessibilityLabel={`${card.title}, ${card.subtitle}`}
              activeOpacity={0.8} onPress={() => router.push(card.route)} style={[styles.discoverCard, { minHeight: fit.card.height, padding: fit.card.padding }]}
            >
              <LinearGradient colors={card.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
              <View style={[styles.cardTop, { marginBottom: fit.card.iconGap }]}>
                <View style={[styles.cardIcon, { width: fit.card.icon, height: fit.card.icon }]}>{card.id === "quotes" ? <Text allowFontScaling={false} style={[styles.quoteMark, { color: card.accent }]}>{"\u201C"}</Text> : <Ionicons name={card.icon} size={25} color={card.accent} />}</View>
                <Ionicons name="arrow-forward" size={19} color={card.accent} style={{ transform: [{ rotate: "-45deg" }] }} />
              </View>
              <Text style={[styles.cardTag, { color: card.accent, marginBottom: fit.card.tagGap }]}>{card.tag}</Text>
              <Text style={styles.cardTitle}>{card.title}</Text>
              <Text style={[styles.cardSubtitle, { marginTop: fit.card.textGap }]}>{card.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Hikayemiz, Duyona'yı keşfet"
          activeOpacity={0.85} onPress={() => router.push("/discover/updates")} style={[styles.storyCard, { marginTop: fit.gap, minHeight: fit.story.height, maxHeight: fit.story.height + 50, padding: fit.story.padding }]}
        >
          <LinearGradient colors={["#F6E9DF", "#EBD3C4"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View style={styles.storyRing} pointerEvents="none" />
          <View style={styles.storyRingSmall} pointerEvents="none" />
          <Ionicons name="leaf" size={92} color="rgba(163,74,56,0.10)" style={styles.storyLeaf} />
          <Text style={[styles.storyTag, { marginBottom: fit.story.tagGap }]}>HİKAYEMİZ</Text>
          <Text style={[styles.storyTitle, { fontSize: fit.story.title, lineHeight: fit.story.titleLine }, fit.story.titleLines === 1 && { maxWidth: "100%" }]}>Birbirimizi duyarak başladık.</Text>
          <Text style={[styles.storyText, { marginTop: fit.story.textGap }]}>Duyona'nın nasıl doğduğunu ve neye inandığımızı birlikte okuyalım.</Text>
          <View style={[styles.storyPill, { marginTop: fit.story.pillGap, paddingVertical: fit.story.pillPadding }]}>
            <Text style={styles.storyPillText}>Hikâyeyi oku</Text>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAF8F5" },
  header: { width: "100%", maxWidth: 760, alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 14, paddingBottom: 18, gap: 16 },
  headerShort: { paddingTop: 6, paddingBottom: 10 },
  headerCopy: { flex: 1 },
  eyebrow: { color: "#95877D", fontSize: 9, fontWeight: "700", letterSpacing: 2, marginBottom: 5 },
  heading: { color: "#382C27", fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: -1.4 },
  headingDot: { color: PRIMARY },
  profileAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: "#FFFFFF", flexShrink: 0 },
  scrollContent: { flexGrow: 1, width: "100%", alignSelf: "center", paddingHorizontal: 20 },
  searchEntry: SEARCH_FIELD_STYLE,
  searchPlaceholder: { flex: 1, minWidth: 0, fontSize: 12, color: SEARCH_COLORS.placeholder, paddingVertical: 10 },
  searchArrow: SEARCH_ACTION_STYLE,
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { color: "#382C27", fontWeight: "600", letterSpacing: -0.5 },
  sectionMark: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  popularCard: { flexGrow: 1, borderRadius: 22, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12 },
  popularCircle: { position: "absolute", width: 180, height: 180, borderRadius: 90, top: -100, right: -35, borderWidth: 28, borderColor: "rgba(163,74,56,0.05)" },
  popularIcon: { width: 44, height: 50, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.6)", justifyContent: "center", alignItems: "center" },
  popularCopy: { flex: 1, minWidth: 0 },
  popularTag: { color: "#9A7056", fontSize: 8, lineHeight: 11, fontWeight: "700", letterSpacing: 1.2 },
  popularTitle: { color: "#493327", fontSize: 17, lineHeight: 23, fontWeight: "700", letterSpacing: -0.4 },
  popularSubtitle: { color: "#8C6C56", fontSize: 11, lineHeight: 17 },
  cardGrid: { flexGrow: 1, flexDirection: "row", gap: 12 },
  discoverCard: { flex: 1, minWidth: 0, borderRadius: 22, overflow: "hidden" },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardIcon: { borderRadius: 15, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" },
  quoteMark: { fontSize: 50, lineHeight: 58, height: 44, includeFontPadding: false, textAlign: "center", fontFamily: Platform.select({ ios: "Georgia", default: "serif" }), fontWeight: "700", marginTop: 8 },
  cardTag: { fontSize: 8, lineHeight: 11, fontWeight: "700", letterSpacing: 1.1 },
  cardTitle: { color: "#382F29", fontSize: 18, lineHeight: 25, fontWeight: "600", letterSpacing: -0.5 },
  cardSubtitle: { fontSize: 11, lineHeight: 17, color: "#8D7F74" },
  storyCard: { flexGrow: 1, borderRadius: 24, overflow: "hidden" },
  storyRing: { position: "absolute", width: 210, height: 210, borderRadius: 105, top: -95, right: -60, borderWidth: 30, borderColor: "rgba(163,74,56,0.07)" },
  storyRingSmall: { position: "absolute", width: 120, height: 120, borderRadius: 60, bottom: -50, left: -30, borderWidth: 18, borderColor: "rgba(255,255,255,0.35)" },
  storyLeaf: { position: "absolute", right: 14, bottom: 10 },
  storyTag: { color: PRIMARY, fontSize: 9, lineHeight: 11, fontWeight: "700", letterSpacing: 1.8 },
  storyTitle: { color: "#4A2E24", fontWeight: "700", letterSpacing: -0.7, maxWidth: "82%" },
  storyText: { color: "#7D5E4F", fontSize: 12, lineHeight: 18, maxWidth: "78%" },
  storyPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: PRIMARY, borderRadius: 999, paddingHorizontal: 15 },
  storyPillText: { color: "#FFFFFF", fontSize: 12, lineHeight: 16, fontWeight: "600" },
});
