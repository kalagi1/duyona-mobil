import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const BG = "#F6F7F9";
const PRIMARY = "#A34A38";
const PALETTE = [
  ["#0891b2", "#0e7490"],
  ["#7c3aed", "#6d28d9"],
  ["#f97316", "#ea580c"],
  ["#10b981", "#059669"],
];

const buildPublishedQuotes = (items) =>
  (Array.isArray(items) ? items : []).map((item) => ({
    id: `published-${item?.id || Math.random()}`,
    label: "Günün Sözü",
    text: item?.quote || "",
    author: item?.author || "Duyona",
    published_at: item?.published_at || item?.created_at || "",
  }));

export default function DiscoverQuotesScreen() {
  const [loading, setLoading] = useState(true);
  const [quotes, setQuotes] = useState([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const publishedRes = await apiClient.get("/daily-quotes/published");
        const next = buildPublishedQuotes(publishedRes?.data || []);
        if (mounted) setQuotes(next);
      } catch {
        if (mounted) setQuotes([]);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const decorated = useMemo(
    () => quotes.map((item, index) => ({ ...item, colors: PALETTE[index % PALETTE.length] })),
    [quotes]
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.container}>
        <AppHeader title="Günün Sözleri" showBack onBackPress={() => router.back()} backgroundColor="#FFFFFF" />

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={PRIMARY} />
          </View>
        ) : (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {decorated.map((item, index) => (
              <View key={item.id}>
                <Text style={[styles.quoteLabel, index === 0 ? styles.quoteLabelPrimary : null]}>
                  {item.label}
                </Text>
                <View style={[styles.quoteCard, { backgroundColor: item.colors[0], height: index === 0 ? 420 : 340 }]}>
                  <View style={styles.quoteBubbleTop} />
                  <View style={[styles.quoteBubbleBottom, { backgroundColor: item.colors[1] }]} />
                  <View style={[styles.quoteIconWrap, index === 0 ? styles.quoteIconCenter : null]}>
                    <MaterialIcons name="format-quote" size={36} color="#fff" />
                  </View>
                  <Text style={[styles.quoteText, index === 0 ? styles.quoteTextMain : null]}>
                    {item.text}
                  </Text>
                  <View style={[styles.quoteAuthorBlock, index === 0 ? styles.quoteAuthorBlockCenter : null]}>
                    <View style={styles.quoteDivider} />
                    <Text style={styles.quoteAuthorName}>{item.author}</Text>
                    <Text style={styles.quoteAuthorHint}>İçerik kaynağı</Text>
                  </View>
                </View>
              </View>
            ))}

            {!decorated.length ? (
              <View style={styles.centerState}>
                <MaterialIcons name="format-quote" size={52} color="#CBD5E1" />
                <Text style={styles.emptyTitle}>Henüz söz bulunamadı</Text>
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },
  container: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: "#1e293b",
    marginRight: 36,
    letterSpacing: 0.3,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 28,
  },
  quoteLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#9ca3af",
    letterSpacing: 2,
    textTransform: "uppercase",
    marginBottom: 10,
    paddingLeft: 2,
  },
  quoteLabelPrimary: {
    color: PRIMARY,
  },
  quoteCard: {
    borderRadius: 24,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
    justifyContent: "flex-end",
    padding: 28,
  },
  quoteBubbleTop: {
    position: "absolute",
    top: -30,
    right: -30,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "#fff",
    opacity: 0.06,
  },
  quoteBubbleBottom: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "70%",
    opacity: 0.5,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
    transform: [{ scaleX: 3 }],
  },
  quoteIconWrap: {
    alignItems: "flex-start",
    marginBottom: 20,
    opacity: 0.7,
  },
  quoteIconCenter: {
    alignItems: "center",
  },
  quoteText: {
    color: "#fff",
    fontSize: 19,
    fontStyle: "italic",
    lineHeight: 30,
    textAlign: "left",
    marginBottom: 20,
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  quoteTextMain: {
    fontSize: 22,
    lineHeight: 34,
    textAlign: "center",
  },
  quoteAuthorBlock: {
    alignItems: "flex-start",
    gap: 10,
  },
  quoteAuthorBlockCenter: {
    alignItems: "center",
  },
  quoteDivider: {
    width: 40,
    height: 3,
    borderRadius: 2,
    backgroundColor: `${PRIMARY}CC`,
  },
  quoteAuthorName: {
    color: "rgba(255,255,255,0.95)",
    fontSize: 13,
    fontWeight: "700",
  },
  quoteAuthorHint: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 10,
    fontWeight: "500",
    marginTop: -4,
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  emptyTitle: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: "700",
    color: "#94a3b8",
  },
});
