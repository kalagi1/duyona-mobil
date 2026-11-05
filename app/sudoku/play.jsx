import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const SUDOKU_PROGRESS_KEY = "@duyona_sudoku_progress_v1";
const SUDOKU_HINTS_KEY = "@duyona_sudoku_daily_hints_v1";
const MAX_LEVEL = 100;
const DAILY_HINT_LIMIT = 3;

const diffLabel = (key) => {
  if (key === "easy") return "KOLAY";
  if (key === "medium") return "ORTA";
  return "ZOR";
};

const emptyNotes = () =>
  Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));

export default function SudokuPlayScreen() {
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";

  const params = useLocalSearchParams();
  const difficulty = String(params?.difficulty || "easy");
  const level = Number(params?.level || 1);
  const [grid, setGrid] = useState([]);
  const [solution, setSolution] = useState([]);
  const [fixed, setFixed] = useState([]);
  const [selected, setSelected] = useState({ row: 0, col: 0 });
  const [notes, setNotes] = useState(emptyNotes());
  const [noteMode, setNoteMode] = useState(false);
  const [lives, setLives] = useState(3);
  const [mistakes, setMistakes] = useState(0);
  const [wrongEntries, setWrongEntries] = useState({});
  const [loading, setLoading] = useState(true);
  const [successVisible, setSuccessVisible] = useState(false);
  const [gameOverVisible, setGameOverVisible] = useState(false);
  const [progressId, setProgressId] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [dailyHintsUsed, setDailyHintsUsed] = useState(0);
  const timerRef = useRef(null);
  const undoRef = useRef([]);
  const wrongEntryTimeoutsRef = useRef({});

  const todayKey = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }, []);
  const remainingHints = Math.max(0, DAILY_HINT_LIMIT - dailyHintsUsed);

  const loadDailyHintUsage = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SUDOKU_HINTS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const used = Number(parsed?.[todayKey] || 0);
      setDailyHintsUsed(Number.isFinite(used) ? Math.max(0, used) : 0);
    } catch {
      setDailyHintsUsed(0);
    }
  }, [todayKey]);

  const incrementDailyHintUsage = async () => {
    const nextUsed = dailyHintsUsed + 1;
    setDailyHintsUsed(nextUsed);
    try {
      const raw = await AsyncStorage.getItem(SUDOKU_HINTS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const next = { ...parsed, [todayKey]: nextUsed };
      await AsyncStorage.setItem(SUDOKU_HINTS_KEY, JSON.stringify(next));
    } catch {
      // local hint persistence should not block gameplay
    }
  };

  const persistCompletedLevel = async () => {
    try {
      const raw = await AsyncStorage.getItem(SUDOKU_PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const current = parsed?.[difficulty] || {};
      const completedLevels = Array.isArray(current?.completedLevels)
        ? current.completedLevels.map(Number).filter(Boolean)
        : [];
      const nextCompleted = Array.from(new Set([...completedLevels, level])).sort((a, b) => a - b);
      const nextUnlockedLevel = Math.min(MAX_LEVEL, Math.max(Number(current?.unlockedLevel || 1), level + 1));

      const next = {
        ...parsed,
        [difficulty]: {
          unlockedLevel: nextUnlockedLevel,
          completedLevels: nextCompleted,
        },
      };

      await AsyncStorage.setItem(SUDOKU_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      // local progress write failure should not block success flow
    }
  };

  const resetBoard = useCallback(async () => {
    setLoading(true);
    setSuccessVisible(false);
    setGameOverVisible(false);
    try {
      const { data } = await apiClient.post("/sudoku/start", {
        difficulty,
        level_number: level,
      });
      setProgressId(data.progress_id);
      setGrid(data.puzzle);
      setSolution(data.solution);
      const fixedGrid = data.puzzle.map((row) => row.map((v) => v !== 0));
      setFixed(fixedGrid);
      setSelected({ row: 0, col: 0 });
      setLives(data.lives ?? 3);
      setMistakes(0);
      setNotes(emptyNotes());
      setWrongEntries({});
      setNoteMode(false);
      undoRef.current = [];
      setElapsed(0);
    } catch {
      router.back();
    } finally {
      setLoading(false);
    }
  }, [difficulty, level]);

  useEffect(() => {
    resetBoard();
  }, [resetBoard]);

  useEffect(() => {
    loadDailyHintUsage();
  }, [loadDailyHintUsage]);

  useEffect(() => {
    if (loading) return;
    timerRef.current = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loading]);

  useEffect(() => () => {
    Object.values(wrongEntryTimeoutsRef.current).forEach((timeoutId) => clearTimeout(timeoutId));
  }, []);

  const timeLabel = useMemo(() => {
    const min = Math.floor(elapsed / 60);
    const sec = elapsed % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }, [elapsed]);

  const completionPercent = useMemo(() => {
    if (!grid?.length) return 0;
    const filled = grid.flat().filter((v) => v !== 0).length;
    return Math.round((filled / 81) * 100);
  }, [grid]);

  const saveUndo = (row, col, prevValue, prevNotes) => {
    undoRef.current.push({ row, col, prevValue, prevNotes });
  };

  const handleNumber = async (num) => {
    if (!grid.length) return;
    const { row, col } = selected;
    if (fixed[row][col]) return;

    if (noteMode) {
      const current = notes[row][col];
      const next = current.includes(num)
        ? current.filter((n) => n !== num)
        : [...current, num];
      const updated = notes.map((r, ri) =>
        r.map((c, ci) => (ri === row && ci === col ? next : c))
      );
      setNotes(updated);
      return;
    }

    if (solution[row][col] !== num) {
      const cellKey = `${row}-${col}`;
      if (wrongEntryTimeoutsRef.current[cellKey]) {
        clearTimeout(wrongEntryTimeoutsRef.current[cellKey]);
      }

      setWrongEntries((prev) => ({
        ...prev,
        [cellKey]: num,
      }));

      wrongEntryTimeoutsRef.current[cellKey] = setTimeout(() => {
        setWrongEntries((prev) => {
          const next = { ...prev };
          delete next[cellKey];
          return next;
        });
        delete wrongEntryTimeoutsRef.current[cellKey];
      }, 1000);

      const nextLives = Math.max(0, lives - 1);
      setLives(nextLives);
      setMistakes((m) => m + 1);
      if (nextLives === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        setGameOverVisible(true);
        return;
      }
      return;
    }

    const prevValue = grid[row][col];
    const prevNotes = notes[row][col];
    saveUndo(row, col, prevValue, prevNotes);

    const cellKey = `${row}-${col}`;
    if (wrongEntryTimeoutsRef.current[cellKey]) {
      clearTimeout(wrongEntryTimeoutsRef.current[cellKey]);
      delete wrongEntryTimeoutsRef.current[cellKey];
    }
    setWrongEntries((prev) => {
      if (!(cellKey in prev)) return prev;
      const next = { ...prev };
      delete next[cellKey];
      return next;
    });

    const updated = grid.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? num : c))
    );
    const updatedNotes = notes.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? [] : c))
    );
    setGrid(updated);
    setNotes(updatedNotes);

    const done = updated.flat().every((v) => v !== 0);
    if (done) {
      await persistCompletedLevel();
      setSuccessVisible(true);
      if (timerRef.current) clearInterval(timerRef.current);
      if (progressId) {
        apiClient.post(`/sudoku/progress/${progressId}/complete`, {
          duration_seconds: elapsed,
          mistakes,
          lives_remaining: lives,
        });
      }
    }
  };

  const handleErase = () => {
    const { row, col } = selected;
    if (fixed[row][col]) return;
    const prevValue = grid[row][col];
    const prevNotes = notes[row][col];
    saveUndo(row, col, prevValue, prevNotes);
    const updated = grid.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? 0 : c))
    );
    setGrid(updated);
  };

  const handleUndo = () => {
    const last = undoRef.current.pop();
    if (!last) return;
    const { row, col, prevValue, prevNotes } = last;
    const updated = grid.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? prevValue : c))
    );
    const updatedNotes = notes.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? prevNotes : c))
    );
    setGrid(updated);
    setNotes(updatedNotes);
  };

  const handleHint = () => {
    if (remainingHints <= 0) {
      Alert.alert("Günlük ipucu hakkı doldu", "Bugün en fazla 3 ipucu kullanabilirsin.");
      return;
    }

    for (let r = 0; r < 9; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        if (grid[r][c] === 0) {
          const value = solution[r][c];
          const updated = grid.map((row, ri) =>
            row.map((cell, ci) => (ri === r && ci === c ? value : cell))
          );
          setGrid(updated);
          incrementDailyHintUsage();
          return;
        }
      }
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top"]}>
        <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
        <View style={styles.container}>
          <View style={styles.loadingWrap}>
            <ActivityIndicator color={PRIMARY} />
            <Text style={styles.loadingText}>Bulmaca hazırlanıyor...</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top"]}>
      <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
      <View style={styles.container}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Sudoku"
            subtitle="Zihin egzersizi"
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
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={16} color={PRIMARY} />
              <Text style={styles.metaText}>{timeLabel}</Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaPillText}>{diffLabel(difficulty)}</Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons name="heart" size={16} color="#EF4444" />
              <Text style={styles.metaText}>{lives}/3</Text>
            </View>
          </View>

          <View style={styles.progressWrap}>
            <Text style={styles.progressText}>Tamamlanma oranı %{completionPercent}</Text>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${completionPercent}%` }]} />
            </View>
          </View>

          <View style={styles.hintInfoCard}>
            <Ionicons name="bulb-outline" size={16} color={PRIMARY} />
            <Text style={styles.hintInfoText}>Bugün kalan ipucu hakkın: {remainingHints}/3</Text>
          </View>

          <View style={styles.boardWrapper}>
            <View style={styles.board}>
              {grid.map((row, r) => (
                <View key={`row-${r}`} style={styles.row}>
                  {row.map((value, c) => {
                    const isSelected = selected.row === r && selected.col === c;
                    const isFixed = fixed[r][c];
                    const wrongCellKey = `${r}-${c}`;
                    const wrongValue = wrongEntries[wrongCellKey];
                    const hasWrongPreview = wrongValue != null && !value;
                    return (
                      <Pressable
                        key={`cell-${r}-${c}`}
                        onPress={() => setSelected({ row: r, col: c })}
                        style={[
                          styles.cell,
                          isSelected && styles.cellSelected,
                          hasWrongPreview && styles.cellWrong,
                          (c + 1) % 3 === 0 && c !== 8 && styles.cellRightBorder,
                          (r + 1) % 3 === 0 && r !== 8 && styles.cellBottomBorder,
                        ]}
                      >
                        {value || hasWrongPreview ? (
                          <Text
                            style={[
                              styles.cellText,
                              isFixed && styles.cellFixed,
                              hasWrongPreview && styles.cellWrongText,
                            ]}
                          >
                            {value || wrongValue}
                          </Text>
                        ) : notes[r][c].length ? (
                          <View style={styles.notesWrap}>
                            {notes[r][c].map((n) => (
                              <Text key={`${r}-${c}-${n}`} style={styles.noteText}>
                                {n}
                              </Text>
                            ))}
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.actionBtn} onPress={handleUndo}>
              <Ionicons name="return-down-back" size={20} color={PRIMARY} />
              <Text style={styles.actionText}>Geri Al</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionBtn} onPress={handleErase}>
              <Ionicons name="trash-outline" size={20} color={PRIMARY} />
              <Text style={styles.actionText}>Sil</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, noteMode && styles.actionBtnActive]}
              onPress={() => setNoteMode((v) => !v)}
            >
              <Ionicons name="create-outline" size={20} color={noteMode ? "#fff" : PRIMARY} />
              <Text style={[styles.actionText, noteMode && styles.actionTextActive]}>Notlar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, remainingHints <= 0 && styles.actionBtnDisabled]}
              onPress={handleHint}
              disabled={remainingHints <= 0}
            >
              <Ionicons name="bulb-outline" size={20} color={PRIMARY} />
              <Text style={styles.actionText}>İpucu</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.numbersCard}>
            <View style={styles.numbersRow}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <TouchableOpacity key={n} style={styles.numberBtn} onPress={() => handleNumber(n)}>
                  <Text style={styles.numberText}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>

        <Modal transparent visible={successVisible} animationType="slide">
          <View style={styles.successOverlay}>
            <View style={styles.successCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <View style={styles.successIcon}>
                <Ionicons name="checkmark" size={26} color="#fff" />
              </View>
              <Text style={styles.successTitle}>Tebrikler!</Text>
              <Text style={styles.successBody}>Seviyeyi başarıyla tamamladınız.</Text>
              <TouchableOpacity
                style={styles.successBtn}
                onPress={() => {
                  setSuccessVisible(false);
                  router.replace("/sudoku");
                }}
              >
                <Text style={styles.successBtnText}>Seviyelere Dön</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal transparent visible={gameOverVisible} animationType="slide">
          <View style={styles.successOverlay}>
            <View style={styles.successCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <View style={[styles.successIcon, styles.gameOverIcon]}>
                <Ionicons name="close" size={24} color="#fff" />
              </View>
              <Text style={styles.successTitle}>Oyun Bitti</Text>
              <Text style={styles.successBody}>Canların tükendi. Bu seviyeyi yeniden deneyebilirsin.</Text>
              <TouchableOpacity
                style={styles.successBtn}
                onPress={() => {
                  resetBoard();
                }}
              >
                <Text style={styles.successBtnText}>Tekrar Oyna</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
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
  loadingWrap: {
    marginTop: 40,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "600",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
  },
  metaRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { color: "#4B5563", fontWeight: "700", fontSize: 13 },
  metaPill: {
    backgroundColor: "#111111",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  metaPillText: { color: "#fff", fontWeight: "700" },
  progressWrap: {
    marginTop: 12,
    paddingHorizontal: 2,
  },
  progressText: {
    color: "#6B7280",
    marginBottom: 8,
    fontSize: 13,
    fontWeight: "600",
  },
  progressBar: {
    width: "100%",
    height: 8,
    borderRadius: 999,
    backgroundColor: "#EEF2F6",
    overflow: "hidden",
  },
  progressFill: {
    height: 8,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  hintInfoCard: {
    marginTop: 12,
    backgroundColor: "#FFF7ED",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#FED7AA",
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hintInfoText: {
    color: "#9A3412",
    fontSize: 12,
    fontWeight: "700",
  },
  boardWrapper: { paddingTop: 14 },
  board: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 8,
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  row: { flexDirection: "row" },
  cell: {
    flex: 1,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#EEF2F6",
    backgroundColor: "#fff",
  },
  cellSelected: {
    backgroundColor: "#FFF4ED",
  },
  cellWrong: {
    backgroundColor: "#FEF2F2",
  },
  cellRightBorder: {
    borderRightWidth: 2,
    borderRightColor: "#D8DEE6",
  },
  cellBottomBorder: {
    borderBottomWidth: 2,
    borderBottomColor: "#D8DEE6",
  },
  cellText: { fontSize: 18, color: PRIMARY, fontWeight: "800" },
  cellFixed: { color: "#667085" },
  cellWrongText: { color: "#DC2626" },
  notesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
  },
  noteText: { fontSize: 10, color: "#98A2B3", marginHorizontal: 1 },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
  },
  actionBtn: {
    flex: 1,
    marginHorizontal: 4,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 11,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  actionBtnActive: {
    backgroundColor: "#111111",
    borderColor: "#111111",
  },
  actionBtnDisabled: {
    opacity: 0.45,
  },
  actionText: { marginTop: 6, fontSize: 11, color: "#6B7280", fontWeight: "700" },
  actionTextActive: { color: "#fff" },
  numbersCard: {
    marginTop: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#ECEFF3",
    padding: 12,
  },
  numbersRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  numberBtn: {
    width: "31%",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  numberText: { fontSize: 18, color: PRIMARY, fontWeight: "800" },
  successOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  successCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    alignItems: "center",
    padding: 24,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  successIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  gameOverIcon: {
    backgroundColor: "#DC2626",
  },
  successTitle: { fontSize: 18, fontWeight: "700", color: "#1f2937" },
  successBody: { color: "#6b7280", marginTop: 6, marginBottom: 16 },
  successBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 16,
  },
  successBtnText: { color: "#fff", fontWeight: "700" },
});
