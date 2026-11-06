import MainTabRedirect from "../components/MainTabRedirect";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { profileQueryOptions } from "../src/services/queryOptions";
import { resolveMediaUrl } from "../src/lib/mediaUrl";
import { SEARCH_ACTION_STYLE, SEARCH_COLORS, SEARCH_FIELD_STYLE } from "../src/theme/search";

const PRIMARY = "#A34A38";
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
  if (params.hashtag) return <Redirect href={{ pathname: "/discover/search", params: { hashtag: params.hashtag } }} />;

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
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
        contentContainerStyle={[styles.scrollContent, embedded && { paddingBottom: 120 }]}
      >
        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Kişi, uzman veya hashtag ara"
          activeOpacity={0.75} onPress={() => router.push("/discover/search")} style={styles.searchEntry}
        >
          <Ionicons name="search-outline" size={21} color={PRIMARY} />
          <Text numberOfLines={1} style={styles.searchPlaceholder}>Kişi, uzman veya #hashtag ara</Text>
          <View style={styles.searchArrow}><Ionicons name="arrow-forward" size={16} color={PRIMARY} /></View>
        </TouchableOpacity>

        <View style={styles.banner}>
          <Image
            source={require("../../assets/images/kesfet-banner.png")}
            style={styles.bannerImage} contentFit="contain" contentPosition="center"
            accessible accessibilityLabel="Duyona. Fikirlerini paylaş, benzer ruhlarla buluş. Düşün, paylaş, keşfet, bağlan."
          />
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>İyi gelen keşifler</Text>
          <View style={styles.sectionMark}><Ionicons name="sparkles-outline" size={17} color={PRIMARY} /></View>
        </View>

        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="En Çok Beğenilenler, Popüler Gönderiler"
          activeOpacity={0.88} onPress={() => router.push("/discover/liked")} style={styles.popularCard}
        >
          <LinearGradient colors={["#F5E9DC", "#EBD6C0"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View pointerEvents="none" style={styles.popularCircle} />
          <View style={styles.popularIcon}><Ionicons name="heart" size={25} color={PRIMARY} /></View>
          <View style={styles.popularCopy}>
            <Text style={styles.popularTag}>TOPLULUĞUN SEVDİKLERİ</Text>
            <Text style={styles.popularTitle}>En Çok Beğenilenler</Text>
            <Text style={styles.popularSubtitle}>Sana da iyi gelecek paylaşımları keşfet.</Text>
          </View>
          <Ionicons name="arrow-forward" size={21} color={PRIMARY} />
        </TouchableOpacity>

        <View style={styles.cardGrid}>
          {DISCOVER_CARDS.map(card => (
            <TouchableOpacity
              key={card.id} accessibilityRole="button" accessibilityLabel={`${card.title}, ${card.subtitle}`}
              activeOpacity={0.8} onPress={() => router.push(card.route)} style={styles.discoverCard}
            >
              <LinearGradient colors={card.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
              <View style={styles.cardTop}>
                <View style={styles.cardIcon}><Ionicons name={card.icon} size={25} color={card.accent} /></View>
                <Ionicons name="arrow-forward" size={19} color={card.accent} style={{ transform: [{ rotate: "-45deg" }] }} />
              </View>
              <Text style={[styles.cardTag, { color: card.accent }]}>{card.tag}</Text>
              <Text style={styles.cardTitle}>{card.title}</Text>
              <Text style={styles.cardSubtitle}>{card.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          accessibilityRole="button" accessibilityLabel="Hikayemiz, Duyona'yı keşfet"
          activeOpacity={0.8} onPress={() => router.push("/discover/updates")} style={styles.storyCard}
        >
          <View style={styles.storyIcon}><Ionicons name="leaf-outline" size={25} color={PRIMARY} /></View>
          <View style={styles.storyCopy}>
            <Text style={styles.storyTitle}>Hikayemiz</Text>
            <Text style={styles.cardSubtitle}>Birbirimizi duyarak başladık.</Text>
          </View>
          <View style={styles.storyArrow}><Ionicons name="arrow-forward" size={19} color={PRIMARY} /></View>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FAF8F5" },
  header: { width: "100%", maxWidth: 760, alignSelf: "center", flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 22, paddingTop: 14, paddingBottom: 18, gap: 16 },
  headerCopy: { flex: 1 },
  eyebrow: { color: "#95877D", fontSize: 9, fontWeight: "700", letterSpacing: 2, marginBottom: 5 },
  heading: { color: "#382C27", fontSize: 34, lineHeight: 41, fontWeight: "700", letterSpacing: -1.4 },
  headingDot: { color: PRIMARY },
  profileAvatar: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, borderColor: "#FFFFFF", flexShrink: 0 },
  scrollContent: { width: "100%", alignSelf: "center", paddingHorizontal: 20, paddingBottom: 28 },
  searchEntry: { ...SEARCH_FIELD_STYLE, marginBottom: 20 },
  searchPlaceholder: { flex: 1, minWidth: 0, fontSize: 12, color: SEARCH_COLORS.placeholder, paddingVertical: 10 },
  searchArrow: SEARCH_ACTION_STYLE,
  banner: { alignSelf: "stretch", aspectRatio: 1884 / 835, borderRadius: 22, overflow: "hidden", backgroundColor: "#F3DFCF" },
  bannerImage: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 13 },
  sectionTitle: { color: "#382C27", fontSize: 19, fontWeight: "600", letterSpacing: -0.5 },
  sectionMark: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  popularCard: { minHeight: 124, padding: 18, borderRadius: 22, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12 },
  popularCircle: { position: "absolute", width: 180, height: 180, borderRadius: 90, top: -100, right: -35, borderWidth: 28, borderColor: "rgba(163,74,56,0.05)" },
  popularIcon: { width: 44, height: 50, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.6)", justifyContent: "center", alignItems: "center" },
  popularCopy: { flex: 1, minWidth: 0, gap: 6 },
  popularTag: { color: "#9A7056", fontSize: 8, fontWeight: "700", letterSpacing: 1.2 },
  popularTitle: { color: "#493327", fontSize: 17, lineHeight: 23, fontWeight: "700", letterSpacing: -0.4 },
  popularSubtitle: { color: "#8C6C56", fontSize: 11, lineHeight: 17 },
  cardGrid: { flexDirection: "row", gap: 12, marginTop: 12 },
  discoverCard: { flex: 1, minWidth: 0, minHeight: 181, borderRadius: 22, padding: 16, overflow: "hidden" },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 19 },
  cardIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: "rgba(255,255,255,0.6)", alignItems: "center", justifyContent: "center" },
  cardTag: { fontSize: 8, fontWeight: "700", letterSpacing: 1.1, marginBottom: 7 },
  cardTitle: { color: "#382F29", fontSize: 18, lineHeight: 25, fontWeight: "600", letterSpacing: -0.5 },
  cardSubtitle: { fontSize: 11, lineHeight: 17, color: "#8D7F74", marginTop: 4 },
  storyCard: { flexDirection: "row", alignItems: "center", gap: 13, backgroundColor: "#F1EAE2", borderRadius: 22, padding: 17, marginTop: 12 },
  storyIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: "#FAF7F3", alignItems: "center", justifyContent: "center" },
  storyCopy: { flex: 1, minWidth: 0 },
  storyTitle: { color: "#49382E", fontSize: 17, fontWeight: "600", letterSpacing: -0.3 },
  storyArrow: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
});
