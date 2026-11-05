import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";

const GAME_CARDS = [
  {
    key: "son-yaprak",
    title: "Son Yaprak",
    description: "Nefes ritmini koru, yaprağı dengede tut ve sakin bir akış yakala.",
    icon: "leaf-outline",
    route: "/profile/son-yaprak",
    badge: "Nefes",
  },
  {
    key: "sudoku",
    title: "Sudoku",
    description: "Seviye seçerek odağını ve zihinsel çevikliğini güçlendir.",
    icon: "grid-outline",
    route: "/sudoku",
    badge: "Odak",
  },
  {
    key: "snake",
    title: "Yılan",
    description: "Akışı koru, ritmi yakala ve en yüksek skorunu zorla.",
    icon: "snake",
    iconSet: "mci",
    route: "/profile/snake",
    badge: "Refleks",
  },
  {
    key: "2048",
    title: "2048",
    description: "Kutuları birleştir, stratejini kur ve hamleni sakin seç.",
    icon: "apps-outline",
    route: "/profile/game-2048",
    badge: "Strateji",
  },
  {
    key: "memory",
    title: "Hafıza",
    description: "Kartları çevir, eşleri bul ve zihnini tazele.",
    icon: "cards-playing-outline",
    iconSet: "mci",
    route: "/profile/memory-game",
    badge: "Zihin",
  },
  {
    key: "stroop",
    title: "Stroop",
    description: "Kelimeyi değil, yazının rengini seç. Refleksini zorla.",
    icon: "contrast-outline",
    route: "/profile/stroop",
    badge: "Hız",
  },
];

export default function GamesHubScreen() {
  const { width } = useWindowDimensions();
  const columns = width >= 760 ? 3 : width >= 350 ? 2 : 1;
  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />

      <View style={styles.headerShell}>
        <AppHeader title="Oyunlar" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} automaticallyAdjustsScrollIndicatorInsets={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>Kısa bir mola için iyi hissettiren oyunlar</Text>
          <Text style={styles.heroText}>
            Zihnini meşgul etmeden toparlayan, küçük ama keyifli deneyimleri buradan hızlıca açabilirsin.
          </Text>
        </View>

        <View style={styles.cardGroup}>
          {GAME_CARDS.map((game, index) => (
            <View key={game.key} style={{ width: `${100 / columns}%`, padding: 6 }}>
              <TouchableOpacity
                accessibilityRole="button" accessibilityLabel={`${game.title}, ${game.badge}`}
                style={styles.card} activeOpacity={0.75} onPress={() => router.push(game.route)}
              >
                <View style={styles.cardTopRow}>
                  <Text style={styles.badgeText}>{game.badge}</Text>
                  <Text style={styles.cardNumber}>{String(index + 1).padStart(2, "0")}</Text>
                </View>
                <View style={styles.gamePreview}>
                  {game.key === "2048" ? <Text style={styles.numberPreview}>2048</Text> : game.key === "sudoku" ? (
                    <View style={styles.sudokuPreview}>{[1, "", 3, "", 5, "", 7, "", 9].map((number, i) => <View key={i} style={styles.sudokuCell}><Text style={styles.sudokuNumber}>{number}</Text></View>)}</View>
                  ) : game.iconSet === "mci" ? <MaterialCommunityIcons name={game.icon} size={48} color={PRIMARY} /> : <Ionicons name={game.icon} size={46} color={PRIMARY} />}
                </View>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{game.title}</Text>
                  <Ionicons name="arrow-forward" size={17} color={PRIMARY} />
                </View>
                <Text style={styles.cardDesc}>{game.description}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: { backgroundColor: "#FFFFFF" },
  content: { width: "100%", maxWidth: 900, alignSelf: "center", paddingHorizontal: 18, paddingTop: 18, paddingBottom: 0 },
  heroBlock: { paddingHorizontal: 6, paddingBottom: 24, gap: 10 },
  heroTitle: { maxWidth: 400, fontSize: 27, lineHeight: 34, fontWeight: "600", letterSpacing: -0.7, color: "#242321" },
  heroText: { maxWidth: 490, fontSize: 14, lineHeight: 21, color: "#797772" },
  cardGroup: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -6 },
  card: { flex: 1, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: "#EAE7E2", backgroundColor: "#FBFAF8" },
  cardTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 },
  badgeText: { fontSize: 11, fontWeight: "500", color: "#797772" },
  cardNumber: { fontSize: 10, color: "#A8A19A", fontVariant: ["tabular-nums"] },
  gamePreview: { height: 98, alignItems: "center", justifyContent: "center" },
  numberPreview: { fontSize: 34, fontWeight: "600", color: PRIMARY, letterSpacing: -1.5 },
  sudokuPreview: { width: 63, height: 63, flexDirection: "row", flexWrap: "wrap" },
  sudokuCell: { width: 21, height: 21, borderWidth: 0.5, borderColor: "#D8C8BD", justifyContent: "center", alignItems: "center" },
  sudokuNumber: { fontSize: 12, color: PRIMARY },
  cardTitleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, marginBottom: 7 },
  cardTitle: { flex: 1, fontSize: 17, fontWeight: "600", letterSpacing: -0.3, color: "#242321" },
  cardDesc: { fontSize: 12, lineHeight: 18, color: "#797772" },
});
