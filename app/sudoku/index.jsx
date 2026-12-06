import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "../components/games/GameHowTo";
import { listSudokuDrafts, sudokuCompletionPercent } from "../src/lib/sudokuDraft";
import { SUDOKU_MODES, sudokuDifficultyLabel } from "../src/lib/sudokuGenerator";
import { currentStreak, dateKeyOf, emptySudokuStats, formatSudokuTime, loadSudokuStats } from "../src/lib/sudokuStats";

const PRIMARY = "#A34A38";
const DAILY_DIFFICULTY = "medium";

function resumeLabelOf(item) {
  const label = sudokuDifficultyLabel(item.difficulty);
  if (item.mode === "daily") return "Günün Sudokusu";
  if (item.mode === "free") return `${label} · Serbest oyun`;
  return `${label} · Seviye ${item.level}`;
}

function resumeParams(item) {
  const params = { difficulty: item.difficulty, resume: "1" };
  if (item.mode === "daily" || item.mode === "free") params.mode = item.mode;
  else params.level = String(item.level);
  return params;
}

export default function SudokuLevelsScreen() {
  const howTo = useGameHowTo("sudoku");
  const [difficulty, setDifficulty] = useState("easy");
  const [savedGame, setSavedGame] = useState(null);
  const [stats, setStats] = useState(emptySudokuStats());
  const today = dateKeyOf(new Date());

  useFocusEffect(useCallback(() => {
    let active = true;
    const todayKey = dateKeyOf(new Date());
    listSudokuDrafts(AsyncStorage).then(drafts => {
      // Dünden kalan günün bulmacası artık geçerli değil.
      const usable = drafts.filter(item => item.mode !== "daily" || item.draft.dailyKey === todayKey);
      if (active) setSavedGame(usable[0] || null);
    }).catch(() => { if (active) setSavedGame(null); });
    loadSudokuStats(AsyncStorage).then(next => { if (active) setStats(next); });
    return () => { active = false; };
  }, []));

  const streak = currentStreak(stats, today);
  const dailyTime = stats.daily.times?.[today];
  const dateLabel = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });

  const resume = () => {
    if (!savedGame) return;
    router.push({ pathname: "/sudoku/play", params: resumeParams(savedGame) });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <StatusBar style="dark" backgroundColor="#FFFFFF" translucent={false} />
      <View style={styles.container}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Sudoku"
            subtitle="Günün bulmacası ve serbest oyun"
            showBack
            onBackPress={() => router.back()}
            centerTitle={false}
            bordered
            backgroundColor="#FFFFFF"
            iconButtonStyle={styles.headerIconButton}
            rightContent={<HowToButton onPress={howTo.open} />}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
          <GameHowTo gameKey="sudoku" visible={howTo.visible} onClose={howTo.close} />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {savedGame && <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Kaldığın Yerden Devam Et"
            style={styles.resumeCard}
            onPress={resume}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.resumeTitle}>Kaldığın Yerden Devam Et</Text>
              <Text style={styles.resumeSubtitle}>{resumeLabelOf(savedGame)} · %{sudokuCompletionPercent(savedGame.draft.grid, savedGame.draft.solution)} tamamlandı</Text>
            </View>
            <Ionicons name="play-circle" size={32} color={PRIMARY} />
          </TouchableOpacity>}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={dailyTime ? "Günün Sudokusu, bugün çözüldü, tekrar oyna" : "Günün Sudokusu, oyna"}
            activeOpacity={0.9}
            onPress={() => router.push({ pathname: "/sudoku/play", params: { difficulty: DAILY_DIFFICULTY, mode: "daily" } })}
          >
            <LinearGradient colors={["#B4543F", "#8E3A2A"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.dailyCard}>
              <View style={styles.dailyTop}>
                <Text style={styles.dailyTag}>GÜNÜN SUDOKUSU</Text>
                <View style={styles.streakPill}>
                  <Ionicons name="flame" size={14} color="#FFD7A8" />
                  <Text style={styles.streakText}>{streak} gün seri</Text>
                </View>
              </View>
              <Text style={styles.dailyTitle}>{dateLabel}</Text>
              <Text style={styles.dailySub}>Herkes bugün aynı bulmacayı çözüyor · {sudokuDifficultyLabel(DAILY_DIFFICULTY)}</Text>
              <View style={styles.dailyButton}>
                {dailyTime ? <Ionicons name="checkmark-circle" size={18} color={PRIMARY} /> : <Ionicons name="play" size={16} color={PRIMARY} />}
                <Text style={styles.dailyButtonText}>{dailyTime ? `Çözüldü · ${formatSudokuTime(dailyTime)}` : "Bugünkünü çöz"}</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>Serbest oyun</Text>
          <Text style={styles.sectionSub}>Zorluğu seç, her seferinde yepyeni bir bulmaca gelsin.</Text>
          <View style={styles.modeGrid}>
            {SUDOKU_MODES.map((item) => {
              const active = item.key === difficulty;
              const wins = Number(stats.wins?.[item.key]) || 0;
              const best = Number(stats.bestTime?.[item.key]) || 0;
              return (
                <TouchableOpacity
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${item.label}, ${item.clues} ipucu, ${wins} çözüm`}
                  onPress={() => setDifficulty(item.key)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <Text style={[styles.modeLabel, active && styles.modeLabelActive]}>{item.label}</Text>
                  <Text style={[styles.modeMeta, active && styles.modeMetaActive]}>{item.clues} ipucu</Text>
                  <Text style={[styles.modeStat, active && styles.modeMetaActive]}>{wins ? `${wins} çözüm${best ? ` · en iyi ${formatSudokuTime(best)}` : ""}` : "Henüz çözülmedi"}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Yeni Oyun Başlat"
            style={styles.startButton}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: "/sudoku/play", params: { difficulty, mode: "free", fresh: "1" } })}
          >
            <Ionicons name="add-circle-outline" size={20} color="#fff" />
            <Text style={styles.startText}>Yeni Oyun Başlat · {sudokuDifficultyLabel(difficulty)}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: { backgroundColor: "#FFFFFF", paddingTop: 8, paddingBottom: 0 },
  headerIconButton: { borderColor: "#DCE2EA", backgroundColor: "#FFFFFF" },
  headerTitle: { fontSize: 17, fontWeight: "800", color: "#121826" },
  headerSubtitle: { fontSize: 12, color: "#8A94A6", marginTop: 2 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  resumeCard: { padding: 16, borderRadius: 18, backgroundColor: "#FFF4ED", flexDirection: "row", alignItems: "center", gap: 10 },
  resumeTitle: { fontSize: 15, fontWeight: "800", color: PRIMARY },
  resumeSubtitle: { marginTop: 6, fontSize: 12, color: "#6B7280" },
  dailyCard: { borderRadius: 24, padding: 20, gap: 6 },
  dailyTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dailyTag: { color: "rgba(255,255,255,0.8)", fontSize: 12, fontWeight: "800", letterSpacing: 1 },
  streakPill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.16)", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  streakText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  dailyTitle: { color: "#FFFFFF", fontSize: 24, lineHeight: 30, fontWeight: "800", marginTop: 6 },
  dailySub: { color: "rgba(255,255,255,0.78)", fontSize: 13, lineHeight: 19 },
  dailyButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FFFFFF", borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, marginTop: 12 },
  dailyButtonText: { color: PRIMARY, fontWeight: "800", fontSize: 14 },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: "#1F2937", marginTop: 8 },
  sectionSub: { fontSize: 13, color: "#6B7280", marginTop: -6 },
  modeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  modeCard: { width: "48%", flexGrow: 1, borderRadius: 18, borderWidth: 1.5, borderColor: "#ECEFF3", backgroundColor: "#FFFFFF", padding: 14, gap: 3 },
  modeCardActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  modeLabel: { fontSize: 17, fontWeight: "800", color: "#1F2937" },
  modeLabelActive: { color: "#FFFFFF" },
  modeMeta: { fontSize: 12, fontWeight: "700", color: PRIMARY },
  modeMetaActive: { color: "rgba(255,255,255,0.85)" },
  modeStat: { fontSize: 11, color: "#8A94A6", marginTop: 2 },
  startButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: PRIMARY, borderRadius: 18, paddingVertical: 16, marginTop: 4 },
  startText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
});
