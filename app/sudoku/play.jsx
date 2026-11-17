import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import apiClient from "../src/lib/apiClient";
import { flushSudokuDraftWrites, readSudokuDraft, writeSudokuDraft, sudokuCompletionPercent, sudokuDraftKey } from "../src/lib/sudokuDraft";
import { usePreventRemove } from "expo-router/react-navigation";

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
  const [boardSpace, setBoardSpace] = useState({ width: 0, height: 0 });
  const [gameSpace, setGameSpace] = useState({ width: 0, height: 0 });
  const landscape = gameSpace.width > gameSpace.height;
  const boardSize = Math.max(0, Math.min(boardSpace.width, boardSpace.height, 480));
  // Android's text layout requires a positive font size before onLayout runs.
  const cellFontSize = Math.max(1, Math.min(22, boardSize / 9 * 0.55));
  const noteLineHeight = Math.max(1, (boardSize - 10) / 9 - 4) / 3;
  const measureSpace = (setter) => ({ nativeEvent: { layout: { width, height } } }) => {
    setter(prev => prev.width === width && prev.height === height ? prev : { width, height });
  };
  const [grid, setGrid] = useState([]);
  const [solution, setSolution] = useState([]);
  const [fixed, setFixed] = useState([]);
  const [selected, setSelected] = useState({ row: 0, col: 0 });
  const [notes, setNotes] = useState(emptyNotes());
  const [noteMode, setNoteMode] = useState(false);
  const [lives, setLives] = useState(3);
  const [mistakes, setMistakes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [successVisible, setSuccessVisible] = useState(false);
  const [gameOverVisible, setGameOverVisible] = useState(false);
  const [progressId, setProgressId] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [dailyHintsUsed, setDailyHintsUsed] = useState(0);
  const [exitVisible, setExitVisible] = useState(false);
  const [exitBusy, setExitBusy] = useState(false);
  const [exitError, setExitError] = useState("");
  const [leaveApproved, setLeaveApproved] = useState(false);
  const [appState, setAppState] = useState(AppState.currentState || "active");
  const navigation = useNavigation();
  const exitActionRef = useRef(null);
  const exitWriteLockRef = useRef(false);
  const timerRef = useRef(null);
  const undoRef = useRef([]);
  const loadedDraftKeyRef = useRef(null);
  const draftKey = sudokuDraftKey(difficulty, level);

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

  const resetBoard = useCallback(async ({ resume = false } = {}) => {
    loadedDraftKeyRef.current = null;
    exitWriteLockRef.current = false;
    setLoading(true);
    setSuccessVisible(false);
    setGameOverVisible(false);
    try {
      await flushSudokuDraftWrites(draftKey);
      let draft = null;
      if (resume) {
        try {
          draft = await readSudokuDraft(AsyncStorage, draftKey);
        } catch {
          // An unavailable local draft should not block starting a new game.
        }
      }
      if (draft) {
        loadedDraftKeyRef.current = draftKey;
        setProgressId(draft.progressId ?? null);
        setGrid(draft.grid);
        setSolution(draft.solution);
        setFixed(draft.fixed);
        setSelected(draft.selected);
        setLives(draft.lives);
        setMistakes(draft.mistakes);
        setNotes(draft.notes);
        setNoteMode(Boolean(draft.noteMode));
        setElapsed(draft.elapsed);
        undoRef.current = [];
        return;
      }
      const { data } = await apiClient.post("/sudoku/start", {
        difficulty,
        level_number: level,
      });
      loadedDraftKeyRef.current = draftKey;
      setProgressId(data.progress_id);
      setGrid(data.puzzle);
      setSolution(data.solution);
      const fixedGrid = data.puzzle.map((row) => row.map((v) => v !== 0));
      setFixed(fixedGrid);
      setSelected({ row: 0, col: 0 });
      setLives(data.lives ?? 3);
      setMistakes(0);
      setNotes(emptyNotes());
      setNoteMode(false);
      undoRef.current = [];
      setElapsed(0);
    } catch {
      router.back();
    } finally {
      setLoading(false);
    }
  }, [difficulty, level, draftKey]);

  useEffect(() => {
    resetBoard({ resume: true });
  }, [resetBoard]);

  useEffect(() => {
    loadDailyHintUsage();
  }, [loadDailyHintUsage]);

  useEffect(() => {
    if (loading || successVisible || gameOverVisible || exitVisible || appState !== "active") return;
    timerRef.current = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loading, successVisible, gameOverVisible, exitVisible, appState]);

  const currentDraft = useMemo(() => ({ version: 1, grid, solution, fixed, selected, notes, noteMode, lives, mistakes, elapsed, progressId }),
    [grid, solution, fixed, selected, notes, noteMode, lives, mistakes, elapsed, progressId]);

  useEffect(() => {
    if (loading || grid.length !== 9 || loadedDraftKeyRef.current !== draftKey || exitWriteLockRef.current) return;
    writeSudokuDraft(AsyncStorage, draftKey, successVisible || lives <= 0 ? null : { ...currentDraft, updatedAt: Date.now() }).catch(() => {});
  }, [loading, grid.length, currentDraft, successVisible, lives, draftKey, appState]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", setAppState);
    return () => subscription.remove();
  }, []);

  const unfinished = !loading && grid.length === 9 && lives > 0 && !successVisible
    && sudokuCompletionPercent(grid, solution) < 100;
  const requestExit = () => {
    if (!unfinished) { router.back(); return; }
    setExitError("");
    setExitVisible(true);
  };
  const cancelExit = () => {
    if (exitBusy) return;
    exitActionRef.current = null;
    exitWriteLockRef.current = false;
    setExitVisible(false);
    setExitError("");
  };
  usePreventRemove(unfinished && !leaveApproved, ({ data }) => {
    if (exitWriteLockRef.current) return;
    exitActionRef.current = data.action;
    setExitError("");
    setExitVisible(true);
  });

  const finishExit = async (save) => {
    if (exitWriteLockRef.current) return;
    exitWriteLockRef.current = true;
    setExitBusy(true);
    setExitError("");
    try {
      await writeSudokuDraft(AsyncStorage, draftKey, save ? { ...currentDraft, updatedAt: Date.now() } : null);
      setExitVisible(false);
      setLeaveApproved(true);
    } catch {
      exitWriteLockRef.current = false;
      setExitError(save ? "Oyun kaydedilemedi. Lütfen tekrar dene." : "Kayıt silinemedi. Lütfen tekrar dene.");
    } finally {
      setExitBusy(false);
    }
  };

  useEffect(() => {
    if (!leaveApproved) return;
    if (exitActionRef.current) navigation.dispatch(exitActionRef.current);
    else if (router.canGoBack()) router.back();
    else router.replace("/sudoku");
  }, [leaveApproved, navigation]);

  const timeLabel = useMemo(() => {
    const min = Math.floor(elapsed / 60);
    const sec = elapsed % 60;
    return `${String(min).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }, [elapsed]);

  const completionPercent = useMemo(() => sudokuCompletionPercent(grid, solution), [grid, solution]);

  const saveUndo = (row, col, prevValue, prevNotes) => {
    undoRef.current.push({ row, col, prevValue, prevNotes });
  };

  const completeBoard = async (updated) => {
    const done = updated.every((r, ri) => r.every((value, ci) => value === solution[ri][ci]));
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

  const handleNumber = async (num) => {
    if (!grid.length || loading || lives <= 0 || successVisible) return;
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

    const prevValue = grid[row][col];
    if (prevValue === num) return;
    saveUndo(row, col, prevValue, notes[row][col]);
    const updated = grid.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? num : c))
    );
    setGrid(updated);
    setNotes(prev => prev.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? [] : c))
    ));

    if (solution[row][col] !== num) {
      const nextLives = Math.max(0, lives - 1);
      setLives(nextLives);
      setMistakes((m) => m + 1);
      if (nextLives === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        setGameOverVisible(true);
      }
      return;
    }

    await completeBoard(updated);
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
    setNotes(prev => prev.map((r, ri) =>
      r.map((c, ci) => (ri === row && ci === col ? [] : c))
    ));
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

  const handleHint = async () => {
    if (loading || lives <= 0 || successVisible) return;
    if (remainingHints <= 0) {
      Alert.alert("Günlük ipucu hakkı doldu", "Bugün en fazla 3 ipucu kullanabilirsin.");
      return;
    }

    for (let r = 0; r < 9; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        if (grid[r][c] !== solution[r][c]) {
          const value = solution[r][c];
          const updated = grid.map((row, ri) =>
            row.map((cell, ci) => (ri === r && ci === c ? value : cell))
          );
          setGrid(updated);
          setNotes(prev => prev.map((row, ri) => row.map((cell, ci) => ri === r && ci === c ? [] : cell)));
          await incrementDailyHintUsage();
          await completeBoard(updated);
          return;
        }
      }
    }
  };

  const gameInfo = <View style={styles.gameInfo}>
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
      <Text style={styles.progressText}>%{completionPercent} tamamlandı · Hücreyi seç, sayıya dokun</Text>
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${completionPercent}%` }]} />
      </View>
    </View>

  </View>;
  const board = (
    <View style={styles.boardWrapper} onLayout={measureSpace(setBoardSpace)} testID="sudoku-board-area">
      <View style={[styles.board, { width: boardSize, height: boardSize }]} testID="sudoku-board">
        {grid.map((row, r) => (
          <View key={`row-${r}`} style={styles.row}>
            {row.map((value, c) => {
              const isSelected = selected.row === r && selected.col === c;
              const isFixed = fixed[r][c];
              const isWrong = value !== 0 && value !== solution[r][c];
              return (
                <Pressable
                  key={`cell-${r}-${c}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${r + 1}. satır, ${c + 1}. sütun${value ? `, ${value}` : ", boş"}${isWrong ? ", yanlış" : ""}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelected({ row: r, col: c })}
                  style={[
                    styles.cell,
                    isSelected && styles.cellSelected,
                    isWrong && styles.cellWrong,
                    (c + 1) % 3 === 0 && c !== 8 && styles.cellRightBorder,
                    (r + 1) % 3 === 0 && r !== 8 && styles.cellBottomBorder,
                  ]}
                >
                  {value ? (
                    <Text
                      style={[
                        styles.cellText,
                        { fontSize: cellFontSize },
                        isFixed && styles.cellFixed,
                        isWrong && styles.cellWrongText,
                      ]}
                    >
                      {value}
                    </Text>
                  ) : notes[r][c].length ? (
                    <View style={styles.notesWrap}>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                        <Text key={`${r}-${c}-${n}`} style={[styles.noteText, { fontSize: Math.min(10, noteLineHeight * 0.8), lineHeight: noteLineHeight }]}>
                          {notes[r][c].includes(n) ? n : " "}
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

  );
  const controls = <View style={styles.controls}>
    <View style={styles.actionsRow}>
      <TouchableOpacity style={styles.actionBtn} accessibilityRole="button" accessibilityLabel="Geri Al" onPress={handleUndo}>
        <Ionicons name="return-down-back" size={20} color={PRIMARY} />
        <Text style={styles.actionText}>Geri Al</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.actionBtn} accessibilityRole="button" accessibilityLabel="Sil" onPress={handleErase}>
        <Ionicons name="trash-outline" size={20} color={PRIMARY} />
        <Text style={styles.actionText}>Sil</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.actionBtn, noteMode && styles.actionBtnActive]}
        accessibilityRole="button"
        accessibilityLabel="Notlar"
        accessibilityState={{ selected: noteMode }}
        onPress={() => setNoteMode((v) => !v)}
      >
        <Ionicons name="create-outline" size={20} color={noteMode ? "#fff" : PRIMARY} />
        <Text style={[styles.actionText, noteMode && styles.actionTextActive]}>Notlar</Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.actionBtn, remainingHints <= 0 && styles.actionBtnDisabled]}
        onPress={handleHint}
        accessibilityLabel={`İpucu, bugün kalan hak ${remainingHints}/3`}
        disabled={remainingHints <= 0}
      >
        <Ionicons name="bulb-outline" size={20} color={PRIMARY} />
        <Text style={styles.actionText}>İpucu {remainingHints}/3</Text>
      </TouchableOpacity>
    </View>

    <View style={styles.numbersCard} testID="sudoku-numbers">
      {[[1, 2, 3, 4, 5], [6, 7, 8, 9]].map((numbers, index) => (
        <View key={index} style={styles.numbersRow}>
          {numbers.map((n) => (
            <TouchableOpacity key={n} style={styles.numberBtn} accessibilityRole="button" accessibilityLabel={`${n} sayısını yerleştir`} onPress={() => handleNumber(n)}>
              <Text style={styles.numberText}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </View>
  </View>;

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top", "bottom", "left", "right"]}>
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
    <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top", "bottom", "left", "right"]}>
      <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
      <View style={styles.container}>
        <View style={styles.headerShell}>
          <AppHeader
            title="Sudoku"
            subtitle="Zihin egzersizi"
            showBack
            onBackPress={requestExit}
            centerTitle={false}
            bordered
            backgroundColor="#FFFFFF"
            iconButtonStyle={styles.headerIconButton}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
        </View>
        <View style={[styles.gameContent, landscape && styles.gameLandscape]} onLayout={measureSpace(setGameSpace)} testID="sudoku-game">
          {landscape ? <>
            {board}
            <View style={[styles.sidePanel, { width: Math.min(300, gameSpace.width * 0.46) }]}>
              {gameInfo}
              {controls}
            </View>
          </> : <>
            {gameInfo}
            {board}
            {controls}
          </>}
        </View>

        <Modal transparent visible={exitVisible} animationType="fade" onRequestClose={cancelExit}>
          <View style={styles.successOverlay}>
            <View style={styles.successCard}>
              <Text style={styles.successTitle}>Oyundan çıkılsın mı?</Text>
              <Text style={styles.successBody}>Kaydederek daha sonra devam edebilirsin. Kaydetmeden çıkarsan bu oyunun kaydı silinir.</Text>
              {!!exitError && <Text accessibilityRole="alert" style={styles.exitError}>{exitError}</Text>}
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kaydet ve Çık" disabled={exitBusy} style={[styles.successBtn, styles.exitBtn]} onPress={() => finishExit(true)}>
                <Text style={styles.successBtnText}>{exitBusy ? "İşleniyor..." : "Kaydet ve Çık"}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kaydetmeden Çık" disabled={exitBusy} style={[styles.exitBtn, styles.exitDiscard]} onPress={() => finishExit(false)}>
                <Text style={styles.exitDiscardText}>Kaydetmeden Çık</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Oyuna Dön" disabled={exitBusy} style={styles.exitBtn} onPress={cancelExit}>
                <Text style={styles.exitReturnText}>Oyuna Dön</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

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
    paddingTop: 0,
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
  gameContent: { flex: 1, minHeight: 0, paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  gameLandscape: { flexDirection: "row" },
  gameInfo: { gap: 6, width: "100%", maxWidth: 480, alignSelf: "center" },
  sidePanel: { justifyContent: "space-between", gap: 8 },
  controls: { gap: 8, width: "100%", maxWidth: 480, alignSelf: "center" },
  metaRow: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 4,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { color: "#4B5563", fontWeight: "700", fontSize: 13 },
  metaPill: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: 999,
  },
  metaPillText: { color: "#fff", fontWeight: "700" },
  progressWrap: {
    paddingHorizontal: 2,
  },
  progressText: {
    color: "#6B7280",
    marginBottom: 3,
    fontSize: 13,
    fontWeight: "600",
  },
  progressBar: {
    width: "100%",
    height: 4,
    borderRadius: 999,
    backgroundColor: "#EEF2F6",
    overflow: "hidden",
  },
  progressFill: {
    height: 4,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  boardWrapper: { flex: 1, minWidth: 0, minHeight: 0, alignItems: "center", justifyContent: "center" },
  board: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  row: { flex: 1, flexDirection: "row" },
  cell: {
    flex: 1,
    minWidth: 0,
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
  noteText: { width: "33.333%", textAlign: "center", color: "#98A2B3" },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  actionBtn: {
    flex: 1,
    minHeight: 48,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 4,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  actionBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  actionBtnDisabled: {
    opacity: 0.45,
  },
  actionText: { marginTop: 2, fontSize: 11, color: "#6B7280", fontWeight: "700" },
  actionTextActive: { color: "#fff" },
  numbersCard: { gap: 6 },
  numbersRow: { flexDirection: "row", gap: 6, justifyContent: "center" },
  numberBtn: {
    flex: 1,
    minHeight: 44,
    backgroundColor: "#F7E7E0",
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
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
  exitBtn: { width: "100%", minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 8, borderRadius: 12 },
  exitDiscard: { backgroundColor: "#FEF2F2" },
  exitDiscardText: { color: "#B91C1C", fontWeight: "700" },
  exitReturnText: { color: "#4B5563", fontWeight: "700" },
  exitError: { color: "#B91C1C", marginBottom: 8 },
  successBtnText: { color: "#fff", fontWeight: "700" },
});
