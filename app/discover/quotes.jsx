import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { COLORS } from "../src/theme/colors";
import { FEED } from "../src/theme/feed";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";

const BG = COLORS.background;
const PRIMARY = COLORS.primary;
const buildPublishedQuotes = (items) =>
  (Array.isArray(items) ? items : []).map((item, index) => ({
    id: `published-${item?.id ?? index}`,
    text: item?.quote || "",
    author: item?.author || "Duyona",
    userId: item?.user_id ? String(item.user_id) : "",
  }));

// Sozu paylasanin profilini acar.
const openQuoteOwner = (item) => router.push({ pathname: "/appointment/detail", params: { id: item.userId } });

function QuoteAuthor({ author, featured = false }) {
  return (
    <View style={[styles.authorRow, featured && styles.featuredAuthorRow]}>
      {author === "Duyona" ? (
        <View style={styles.authorLogoFrame}>
          <Image source={require("../../image.png")} style={styles.authorLogo} resizeMode="contain" accessible={false} />
        </View>
      ) : (
        <View style={styles.authorMark}><View style={styles.authorLine} /></View>
      )}
      <Text style={[styles.authorName, author === "Duyona" && styles.brandName]}>{author}</Text>
    </View>
  );
}

export default function DiscoverQuotesScreen() {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [quotes, setQuotes] = useState([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      setError(false);
      try {
        const response = await apiClient.get("/daily-quotes/published");
        if (mounted) setQuotes(buildPublishedQuotes(response?.data));
      } catch {
        if (mounted) { setQuotes([]); setError(true); }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [retry]);

  const featured = quotes[0];
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <AppHeader
        title="Günün Sözü"
        variant="standard"
        showBack
        onBackPress={() => { if (router.canGoBack()) router.back(); else router.replace("/discover"); }}
      />
      {loading ? (
        <View style={styles.centerState}>
          <SnakeLoader />
          <Text style={styles.stateCopy}>Sözler yükleniyor…</Text>
        </View>
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
          automaticallyAdjustsScrollIndicatorInsets={false} showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 16 }]}
        >
          {featured ? (
            <TouchableOpacity style={styles.featuredCard} activeOpacity={0.85} disabled={!featured.userId}
              accessibilityRole={featured.userId ? "button" : undefined} onPress={() => openQuoteOwner(featured)}>
              <LinearGradient colors={["#F7E5D8", "#FCF4ED", "#F0E7E1"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
              <View style={styles.cardAccent} />
              <View style={styles.featuredHeader}>
                <View style={styles.featuredLabel}>
                  <Ionicons name="sunny-outline" size={12} color={PRIMARY} />
                  <Text style={styles.featuredLabelText}>GÜNÜN SÖZÜ</Text>
                </View>
                <View style={styles.quoteSeal}><MaterialIcons name="format-quote" size={23} color={PRIMARY} accessible={false} /></View>
              </View>
              <Text style={[styles.featuredText, featured.text.length > 220 && styles.featuredTextLong]}>{featured.text}</Text>
              <QuoteAuthor author={featured.author} featured />
            </TouchableOpacity>
          ) : (
            <View style={styles.emptyState}>
              <View style={styles.stateIcon}><Ionicons name={error ? "cloud-offline-outline" : "chatbox-ellipses-outline"} size={28} color={PRIMARY} /></View>
              <Text style={styles.stateTitle}>{error ? "Sözler yüklenemedi" : "Yeni sözler burada buluşacak"}</Text>
              <Text style={styles.stateCopy}>{error ? "Bağlantını kontrol edip yeniden deneyebilirsin." : "Henüz yayınlanmış bir söz yok."}</Text>
              {error && <TouchableOpacity accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={styles.retryButton}><Text style={styles.retryText}>Yeniden dene</Text></TouchableOpacity>}
            </View>
          )}

          {quotes.length > 1 && (
            <View style={styles.archive}>
              <View style={styles.archiveHeader}>
                <Text style={styles.sectionTitle}>Biraz daha ilham</Text>
                <View style={styles.countBadge}><Text style={styles.countText}>{quotes.length - 1} söz</Text></View>
              </View>
              {quotes.slice(1).map(item => (
                <TouchableOpacity key={item.id} style={styles.quoteCard} activeOpacity={0.85} disabled={!item.userId}
                  accessibilityRole={item.userId ? "button" : undefined} onPress={() => openQuoteOwner(item)}>
                  <View style={styles.smallQuoteMark}><MaterialIcons name="format-quote" size={20} color="#AD7C65" accessible={false} /></View>
                  <View style={styles.quoteBody}>
                    <Text style={styles.quoteText}>{item.text}</Text>
                    <QuoteAuthor author={item.author} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  content: { flexGrow: 1, width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingHorizontal: FEED.space.lg, paddingTop: FEED.space.lg },
  featuredCard: { borderRadius: 20, overflow: "hidden", backgroundColor: "#F8F3ED", padding: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: "#E5CCB9" },
  cardAccent: { position: "absolute", left: 0, top: 25, width: 3, height: 28, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: PRIMARY },
  quoteSeal: { width: 32, height: 32, borderRadius: 11, backgroundColor: "#FFFFFF70", alignItems: "center", justifyContent: "center" },
  featuredHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  featuredLabel: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 9, backgroundColor: "#FFFFFF80" },
  featuredLabelText: { color: PRIMARY, fontSize: 9, lineHeight: 14, fontWeight: "700", letterSpacing: 1.2 },
  featuredText: { color: "#51392D", fontSize: 19, lineHeight: 29, letterSpacing: -0.2, paddingTop: 17, paddingBottom: 19 },
  featuredTextLong: { fontSize: 17, lineHeight: 27 },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 12 },
  featuredAuthorRow: { marginTop: 0, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#DCC6B5" },
  authorLogoFrame: { width: 26, height: 26, borderRadius: 8, backgroundColor: "#FFFFFF80", alignItems: "center", justifyContent: "center" },
  authorLogo: { width: 24, height: 24 },
  authorMark: { width: 22, alignItems: "center", justifyContent: "center" },
  authorLine: { width: 18, height: 1, backgroundColor: PRIMARY },
  authorName: { flexShrink: 1, color: "#8A6551", fontSize: 11, lineHeight: 18, fontWeight: "400" },
  brandName: { fontFamily: "TanPearl", fontSize: 12, fontWeight: "400", lineHeight: 22, paddingHorizontal: 3 },
  archive: { marginTop: 20, gap: 10 },
  archiveHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 2 },
  sectionTitle: { color: COLORS.text, fontSize: 14, lineHeight: 20, fontWeight: "600", letterSpacing: -0.2 },
  countBadge: { borderRadius: FEED.radius.small, backgroundColor: COLORS.surfaceMuted, paddingHorizontal: 9, paddingVertical: 4 },
  countText: { color: COLORS.textSoft, fontSize: 11, lineHeight: 16 },
  quoteCard: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: "#FFFFFF", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E9DCD2", borderRadius: 16, padding: 16 },
  smallQuoteMark: { width: 28, height: 28, borderRadius: 9, backgroundColor: "#F8EFE7", alignItems: "center", justifyContent: "center", marginTop: 2 },
  quoteBody: { flex: 1, minWidth: 0 },
  quoteText: { color: "#55463C", fontSize: 16, lineHeight: 25, letterSpacing: -0.1 },
  centerState: { ...EMPTY_LAYOUT, flex: 1, padding: FEED.space.xl, gap: FEED.space.md },
  emptyState: { ...EMPTY_LAYOUT, paddingHorizontal: FEED.space.lg, paddingVertical: 40, gap: FEED.space.md },
  stateIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: COLORS.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  stateTitle: EMPTY_TITLE,
  stateCopy: EMPTY_DESCRIPTION,
  retryButton: { minHeight: FEED.touch, paddingHorizontal: 22, borderRadius: FEED.radius.media, backgroundColor: COLORS.primarySoft, justifyContent: "center", marginTop: 6 },
  retryText: { color: PRIMARY, fontSize: 13, fontWeight: "600" },
});
