import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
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
  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />

      <View style={styles.headerShell}>
        <AppHeader title="Oyunlar" showBack onBackPress={() => router.back()} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.heroBlock}>
          <Text style={styles.heroTitle}>Kısa bir mola için iyi hissettiren oyunlar</Text>
          <Text style={styles.heroText}>
            Zihnini meşgul etmeden toparlayan, küçük ama keyifli deneyimleri buradan hızlıca açabilirsin.
          </Text>
        </View>

        <View style={styles.cardGroup}>
          {GAME_CARDS.map((game) => (
            <TouchableOpacity
              key={game.key}
              style={styles.card}
              activeOpacity={0.88}
              onPress={() => router.push(game.route)}
            >
              <View style={styles.cardLeft}>
                <LinearGradient
                  colors={["#C56A52", "#7A3226"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardIconWrap}
                >
                  {game.iconSet === "mci" ? (
                    <MaterialCommunityIcons name={game.icon} size={24} color="#FFFFFF" />
                  ) : (
                    <Ionicons name={game.icon} size={22} color="#FFFFFF" />
                  )}
                </LinearGradient>
                <View style={styles.cardBody}>
                  <View style={styles.cardTopRow}>
                    <Text style={styles.cardTitle}>{game.title}</Text>
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{game.badge}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardDesc}>{game.description}</Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#A0A8B8" />
            </TouchableOpacity>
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
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 4,
    paddingBottom: 0,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 40,
  },
  heroBlock: {
    marginBottom: 18,
    gap: 6,
  },
  heroTitle: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: "800",
    color: "#121826",
  },
  heroText: {
    fontSize: 14,
    lineHeight: 21,
    color: "#6B7280",
  },
  cardGroup: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F7",
    borderRadius: 24,
    overflow: "hidden",
  },
  card: {
    minHeight: 92,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  cardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingRight: 10,
  },
  cardIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "800",
    color: "#121826",
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#FFF4EE",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: "#6B7280",
  },
});
