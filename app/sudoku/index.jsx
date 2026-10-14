import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const LEVEL_COUNT = 100;
const SUDOKU_PROGRESS_KEY = "@duyona_sudoku_progress_v1";

const DIFFICULTIES = [
  { key: "easy", label: "Kolay" },
  { key: "medium", label: "Orta" },
  { key: "hard", label: "Zor" },
];

export default function SudokuLevelsScreen() {
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";

  const [difficulty, setDifficulty] = useState("easy");
  const [levels, setLevels] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadLocalProgress = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SUDOKU_PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }, []);

  const loadLevels = useCallback(async () => {
    setLoading(true);
    try {
      let remoteLevels = [];
      try {
        const { data } = await apiClient.get(`/sudoku/levels?difficulty=${difficulty}`);
        remoteLevels = Array.isArray(data) ? data : [];
      } catch {
        remoteLevels = [];
      }

      const progressMap = await loadLocalProgress();
      const difficultyProgress = progressMap?.[difficulty] || {};
      const completedLevels = new Set(
        Array.isArray(difficultyProgress?.completedLevels) ? difficultyProgress.completedLevels.map(Number) : []
      );
      const remoteCompleted = new Set(
        remoteLevels.filter((item) => item?.completed).map((item) => Number(item?.level_number)).filter(Boolean)
      );
      const mergedCompleted = new Set([...completedLevels, ...remoteCompleted]);
      const highestCompletedLevel = Math.max(0, ...Array.from(mergedCompleted));
      const unlockedLevel = Math.min(
        LEVEL_COUNT,
        Math.max(
          1,
          Number(difficultyProgress?.unlockedLevel || 1),
          highestCompletedLevel > 0 ? highestCompletedLevel + 1 : 1
        )
      );

      const generatedLevels = Array.from({ length: LEVEL_COUNT }, (_, index) => {
        const levelNumber = index + 1;
        return {
          id: `${difficulty}-${levelNumber}`,
          level_number: levelNumber,
          completed: mergedCompleted.has(levelNumber),
          unlocked: levelNumber <= unlockedLevel,
        };
      });

      setLevels(generatedLevels);
    } catch {
      setLevels([]);
    } finally {
      setLoading(false);
    }
  }, [difficulty, loadLocalProgress]);

  useFocusEffect(
    useCallback(() => {
      loadLevels();
    }, [loadLevels])
  );

  const unlockedLevels = useMemo(
    () => new Set(levels.filter((item) => item?.unlocked).map((item) => item.level_number)),
    [levels]
  );

  const renderItem = ({ item }) => {
    const isUnlocked = unlockedLevels.has(item.level_number);
    const isCompleted = item.completed;
    return (
      <TouchableOpacity
        style={[styles.levelCard, !isUnlocked && styles.levelLocked]}
        onPress={() =>
          isUnlocked &&
          router.push({
            pathname: "/sudoku/play",
            params: { difficulty, level: String(item.level_number) },
          })
        }
        disabled={!isUnlocked}
      >
        <View>
          <Text style={styles.levelTitle}>Seviye {item.level_number}</Text>
          <Text style={styles.levelSub}>{DIFFICULTIES.find((d) => d.key === difficulty)?.label}</Text>
        </View>
        <View style={styles.levelStatus}>
          {isCompleted ? (
            <View style={styles.levelBadge}>
              <Ionicons name="checkmark" size={14} color="#fff" />
              <Text style={styles.levelBadgeText}>Tamamlandı</Text>
            </View>
          ) : isUnlocked ? (
            <View style={styles.playWrap}>
              <Ionicons name="play" size={16} color={PRIMARY} />
            </View>
          ) : (
            <Ionicons name="lock-closed" size={16} color="#9CA3AF" />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top", "bottom"]}>
      <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
      <View style={styles.container}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Sudoku"
            subtitle="Seviyeni seç ve başla"
            showBack
            onBackPress={() => router.back()}
            centerTitle={false}
            bordered
            backgroundColor="#FFFFFF"
            iconButtonStyle={styles.headerIconButton}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
        </View>

        <View style={styles.difficultyWrap}>
          <View style={styles.difficultyRow}>
            {DIFFICULTIES.map((d) => {
              const active = d.key === difficulty;
              return (
                <TouchableOpacity
                  key={d.key}
                  onPress={() => setDifficulty(d.key)}
                  style={[styles.difficultyPill, active && styles.difficultyActive]}
                >
                  <Text style={[styles.difficultyText, active && styles.difficultyTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={PRIMARY} />
            <Text style={styles.loadingText}>Seviyeler hazırlanıyor...</Text>
          </View>
        ) : (
          <FlatList
            contentContainerStyle={styles.list}
            data={levels}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#121826",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#8A94A6",
    marginTop: 2,
  },
  difficultyWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  difficultyRow: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#F6F7F9",
    borderRadius: 16,
    padding: 4,
  },
  difficultyPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "transparent",
    alignItems: "center",
  },
  difficultyActive: {
    backgroundColor: "#111111",
  },
  difficultyText: {
    color: "#6B7280",
    fontSize: 13,
    fontWeight: "700",
  },
  difficultyTextActive: {
    color: "#fff",
  },
  loadingWrap: {
    marginTop: 32,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "600",
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 28,
    gap: 12,
  },
  levelCard: {
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  levelLocked: {
    opacity: 0.58,
  },
  levelTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
  },
  levelSub: {
    color: "#8A94A6",
    marginTop: 5,
    fontSize: 12,
    fontWeight: "600",
  },
  levelStatus: {
    alignItems: "flex-end",
  },
  playWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF4ED",
  },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#111111",
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  levelBadgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
});
