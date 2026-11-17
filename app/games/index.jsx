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

const PLAY_HINTS = {
  "son-yaprak": "Nefes ritmini koru ve yaprağı dengele",
  sudoku: "Bir hücre seç, ardından sayıya dokun",
  snake: "Yön tuşlarıyla veya kaydırarak oyna",
  "2048": "Aynı sayıları kaydırarak birleştir",
  memory: "İki kart aç, aynı sembolleri eşleştir",
  stroop: "Kelimeye değil, yazının rengine dokun",
};
export default function GamesHubScreen() {
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 2 : 1;
  return <SafeAreaView style={styles.screen} edges={["top", "left", "right", "bottom"]}>
    <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
    <AppHeader title="Oyunlar" showBack onBackPress={() => router.back()} />
    <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={styles.content}>
      <View style={styles.intro}><Text style={styles.heading}>Küçük bir oyun molası</Text><Text style={styles.description}>6 oyun · Birini seç, hemen oynamaya başla.</Text></View>
      <View style={styles.grid}>{GAME_CARDS.map(game => <View key={game.key} style={{ width: `${100 / columns}%`, padding: 5 }}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${game.title}, ${game.badge}`} accessibilityHint={PLAY_HINTS[game.key]} onPress={() => router.push(game.route)} activeOpacity={0.75} style={styles.card}>
          <View style={styles.icon}>{game.key === "2048" ? <Text style={styles.number}>2048</Text> : game.iconSet === "mci" ? <MaterialCommunityIcons name={game.icon} size={27} color={PRIMARY} /> : <Ionicons name={game.icon} size={27} color={PRIMARY} />}</View>
          <View style={styles.copy}><Text style={styles.badge}>{game.badge}</Text><Text style={styles.title}>{game.title}</Text><Text style={styles.hint}>{PLAY_HINTS[game.key]}</Text></View>
          <View style={styles.play}><Ionicons name="play" size={15} color={PRIMARY} /><Text style={styles.playText}>Oyna</Text></View>
        </TouchableOpacity>
      </View>)}</View>
    </ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { padding: 11, paddingBottom: 24, width: "100%", maxWidth: 900, alignSelf: "center" },
  intro: { paddingHorizontal: 5, paddingTop: 8, paddingBottom: 14, gap: 5 },
  heading: { color: "#1F2937", fontSize: 19, lineHeight: 27, fontWeight: "700" },
  description: { color: "#6B7280", fontSize: 13, lineHeight: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  card: { minHeight: 110, flexDirection: "row", alignItems: "center", padding: 12, gap: 11, borderRadius: 18, backgroundColor: "#FAF8F6", borderWidth: 1, borderColor: "#EFE7E2" },
  icon: { width: 48, height: 48, borderRadius: 15, backgroundColor: "#F7E7E0", justifyContent: "center", alignItems: "center" },
  number: { color: PRIMARY, fontSize: 16, fontWeight: "800" },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  badge: { fontSize: 10, lineHeight: 14, color: PRIMARY, fontWeight: "600" },
  title: { fontSize: 16, lineHeight: 22, color: "#1F2937", fontWeight: "700" },
  hint: { fontSize: 12, lineHeight: 18, color: "#6B7280" },
  play: { minWidth: 38, minHeight: 44, alignItems: "center", justifyContent: "center", gap: 4 },
  playText: { color: PRIMARY, fontSize: 10, fontWeight: "600" },
});
