import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "../components/games/GameHowTo";
import apiClient from "../src/lib/apiClient";
import { flushSudokuDraftWrites, readSudokuDraft, writeSudokuDraft, sudokuCompletionPercent, sudokuDraftKey } from "../src/lib/sudokuDraft";
import { dailySeed, generateSudoku, sudokuDifficultyLabel } from "../src/lib/sudokuGenerator";
import { dateKeyOf, formatSudokuTime, recordSudokuWin } from "../src/lib/sudokuStats";
import { usePreventRemove } from "expo-router/react-navigation";

const PRIMARY = "#A34A38";
const SUDOKU_PROGRESS_KEY = "@duyona_sudoku_progress_v1";
const SUDOKU_HINTS_KEY = "@duyona_sudoku_daily_hints_v1";
const MAX_LEVEL = 100;
const DAILY_HINT_LIMIT = 3;

const diffLabel = (key) => sudokuDifficultyLabel(key).toLocaleUpperCase("tr-TR");

const sameBox = (r1, c1, r2, c2) => Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3);

// Sayı tuşu: yalnız kendi verisi değişince yeniden çizilir.
const NumberKey = memo(function NumberKey({ n, placed, active, noteMode, onPress }) {
  const left = Math.max(0, 9 - placed);
  const finished = left === 0;
  const lit = active && !finished;
  return (
    <TouchableOpacity
      style={[styles.numberBtn, lit && styles.numberBtnActive, finished && styles.numberBtnDone, noteMode && styles.numberBtnNote]}
      accessibilityRole="button"
      accessibilityLabel={`${n} sayısını yerleştir`}
      accessibilityHint={finished ? "Hepsi yerleşti" : `${left} tane kaldı`}
      accessibilityState={{ disabled: finished }}
      disabled={finished}
      activeOpacity={0.7}
      onPress={() => onPress(n)}
    >
      <Text style={[styles.numberText, lit && styles.numberTextActive, finished && styles.numberTextDone]}>{n}</Text>
      {finished ? <Ionicons name="checkmark" size={16} color="#B7BEC9" /> : (
        <View style={styles.dotsRow}>
          {Array.from({ length: 9 }, (_, i) => (
            <View key={i} style={[styles.dot, i < placed && styles.dotFilled, active && (i < placed ? styles.dotFilledActive : styles.dotActive)]} />
          ))}
        </View>
      )}
    </TouchableOpacity>
  );
});
// Her kare ayrı ve hafızalı: dokunuşta ya da sayaç ilerlerken yalnız değişen kareler yeniden çizilir.
const SudokuCell = memo(function SudokuCell({ r, c, value, isFixed, isWrong, isPeer, isSame, isSelected, cellNotes, fontSize, noteLineHeight, onSelect }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${r + 1}. satır, ${c + 1}. sütun${value ? `, ${value}` : ", boş"}${isWrong ? ", yanlış" : ""}`}
      accessibilityState={{ selected: isSelected }}
      onPress={() => onSelect(r, c)}
      style={[
        styles.cell,
        isPeer && styles.cellPeer,
        isSame && styles.cellSame,
        isSelected && styles.cellSelected,
        isWrong && styles.cellWrong,
        (c + 1) % 3 === 0 && c !== 8 && styles.cellRightBorder,
        (r + 1) % 3 === 0 && r !== 8 && styles.cellBottomBorder,
      ]}
    >
      {value ? (
        <Text style={[styles.cellText, { fontSize }, isFixed && styles.cellFixed, isWrong && styles.cellWrongText]}>
          {value}
        </Text>
      ) : cellNotes.length ? (
        <View style={styles.notesWrap}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
            <Text key={`${r}-${c}-${n}`} style={[styles.noteText, { fontSize: Math.min(10, noteLineHeight * 0.8), lineHeight: noteLineHeight }]}>
              {cellNotes.includes(n) ? n : " "}
            </Text>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
});

const emptyNotes = () =>
  Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => []));

export default function SudokuPlayScreen() {
  const howTo = useGameHowTo("sudoku");
  const topBarBg = "#FFFFFF";
  const statusStyle = "dark";

  const params = useLocalSearchParams();
  const difficulty = String(params?.difficulty || "easy");
  const level = Number(params?.level || 1);
  // mode: "daily" (günün bulmacası) | "free" (serbest, telefonda üretilir) | boş (eski seviye sistemi, sunucudan)
  const mode = params?.mode === "daily" || params?.mode === "free" ? params.mode : null;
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
  const seedRef = useRef(null);
  const [result, setResult] = useState(null);
  const draftKey = sudokuDraftKey(difficulty, mode || level);

  const todayKey = useMemo(() => dateKeyOf(new Date()), []);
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
    setResult(null);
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
      // Günün bulmacasının dünden kalan kaydı geçersizdir.
      if (draft && mode === "daily" && draft.dailyKey !== todayKey) draft = null;
      if (draft && mode === "free" && Number.isFinite(draft.seed)) seedRef.current = draft.seed;
      if (!draft && mode) {
        // Bulmacayı telefonda üret; yükleme göstergesi çizilebilsin diye bir an bekle.
        await new Promise((resolve) => setTimeout(resolve, 30));
        if (mode === "free" && seedRef.current == null) seedRef.current = Math.floor(Math.random() * 4294967296);
        const seed = mode === "daily" ? dailySeed(todayKey, difficulty) : seedRef.current;
        const board = generateSudoku(difficulty, seed);
        loadedDraftKeyRef.current = draftKey;
        setProgressId(null);
        setGrid(board.puzzle);
        setSolution(board.solution);
        setFixed(board.puzzle.map((row) => row.map((v) => v !== 0)));
        setSelected({ row: 0, col: 0 });
        setLives(3);
        setMistakes(0);
        setNotes(emptyNotes());
        setNoteMode(false);
        undoRef.current = [];
        setElapsed(0);
        return;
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
  }, [difficulty, level, draftKey, mode, todayKey]);

  const freshStart = params?.fresh === "1";
  useEffect(() => {
    resetBoard({ resume: !freshStart });
  }, [resetBoard, freshStart]);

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

  const currentDraft = useMemo(() => ({
    version: 1, grid, solution, fixed, selected, notes, noteMode, lives, mistakes, elapsed, progressId,
    ...(mode === "daily" ? { dailyKey: todayKey } : {}),
    ...(mode === "free" && seedRef.current != null ? { seed: seedRef.current } : {}),
  }), [grid, solution, fixed, selected, notes, noteMode, lives, mistakes, elapsed, progressId, mode, todayKey]);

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
      if (mode) {
        const outcome = await recordSudokuWin(AsyncStorage, { difficulty, mode, seconds: elapsed });
        setResult({ seconds: elapsed, mistakes, record: outcome.record, streak: outcome.streak, daily: mode === "daily" });
      } else {
        await persistCompletedLevel();
      }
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
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      const nextLives = Math.max(0, lives - 1);
      setLives(nextLives);
      setMistakes((m) => m + 1);
      if (nextLives === 0) {
        if (timerRef.current) clearInterval(timerRef.current);
        setGameOverVisible(true);
      }
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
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
        <Text style={styles.metaPillText}>{mode === "daily" ? `GÜNLÜK · ${diffLabel(difficulty)}` : diffLabel(difficulty)}</Text>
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
  const handleNumberRef = useRef(null);
  // Tuşlar hafızalı kalsın diye en güncel işleyiciyi ref üzerinden veriyoruz (bilerek çizim sırasında yazılır).
  handleNumberRef.current = handleNumber;
  const pressNumber = useCallback((n) => handleNumberRef.current?.(n), []);
  const selectCell = useCallback((row, col) => setSelected((prev) => (prev.row === row && prev.col === col ? prev : { row, col })), []);
  const selectedValue = grid[selected.row]?.[selected.col] || 0;
  // Her rakamdan tahtada doğru yerleşmiş kaç tane var (9 olunca o tuş söner).
  const placedCounts = useMemo(() => {
    const counts = Array(10).fill(0);
    grid.forEach((row, r) => row.forEach((value, c) => { if (value && value === solution[r]?.[c]) counts[value] += 1; }));
    return counts;
  }, [grid, solution]);
  const board = (
    <View style={[styles.boardWrapper, !landscape && styles.boardWrapperPortrait]} onLayout={measureSpace(setBoardSpace)} testID="sudoku-board-area">
      <View style={[styles.board, { width: boardSize, height: boardSize }]} testID="sudoku-board">
        {grid.map((row, r) => (
          <View key={`row-${r}`} style={styles.row}>
            {row.map((value, c) => {
              const isSelected = selected.row === r && selected.col === c;
              const isFixed = fixed[r][c];
              const isWrong = value !== 0 && value !== solution[r][c];
              const isPeer = !isSelected && (selected.row === r || selected.col === c || sameBox(selected.row, selected.col, r, c));
              const isSame = !isSelected && selectedValue !== 0 && value === selectedValue && !isWrong;
              return (
                <SudokuCell
                  key={`cell-${r}-${c}`}
                  r={r}
                  c={c}
                  value={value}
                  isFixed={isFixed}
                  isWrong={isWrong}
                  isPeer={isPeer}
                  isSame={isSame}
                  isSelected={isSelected}
                  cellNotes={notes[r][c]}
                  fontSize={cellFontSize}
                  noteLineHeight={noteLineHeight}
                  onSelect={selectCell}
                />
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
      {[[1, 2, 3, 4, 5], [6, 7, 8, 9]].map((numbers, rowIndex) => <View key={rowIndex} style={styles.numbersRow}>
        {numbers.map((n) => {
          return (
            <NumberKey key={n} n={n} placed={placedCounts[n]} active={selectedValue === n} noteMode={noteMode} onPress={pressNumber} />
          );
        })}
      </View>)}
    </View>
  </View>;

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: topBarBg }]} edges={["top", "bottom", "left", "right"]}>
        <StatusBar style={statusStyle} backgroundColor={topBarBg} translucent={false} />
        <View style={styles.container}>
          <View style={styles.loadingWrap}>
            <SnakeLoader />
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
            rightContent={<HowToButton onPress={howTo.open} />}
            titleStyle={styles.headerTitle}
            subtitleStyle={styles.headerSubtitle}
          />
          <GameHowTo gameKey="sudoku" visible={howTo.visible} onClose={howTo.close} />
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
              <Text style={styles.successTitle}>{result?.record ? "Yeni rekor!" : "Tebrikler!"}</Text>
              <Text style={styles.successBody}>{result ? (result.daily ? "Günün Sudokusu'nu çözdün." : "Bulmacayı çözdün.") : "Seviyeyi başarıyla tamamladınız."}</Text>
              {result ? (
                <View style={styles.resultRow}>
                  <View style={styles.resultItem}><Text style={styles.resultValue}>{formatSudokuTime(result.seconds)}</Text><Text style={styles.resultLabel}>SÜRE</Text></View>
                  <View style={styles.resultItem}><Text style={styles.resultValue}>{result.mistakes}</Text><Text style={styles.resultLabel}>HATA</Text></View>
                  {result.daily ? <View style={styles.resultItem}><Text style={styles.resultValue}>{result.streak}</Text><Text style={styles.resultLabel}>GÜN SERİSİ</Text></View> : null}
                </View>
              ) : null}
              {mode ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.successBtn}
                  onPress={() => {
                    if (mode === "free") {
                      seedRef.current = null;
                      resetBoard();
                    } else {
                      setSuccessVisible(false);
                      router.replace({ pathname: "/sudoku/play", params: { mode: "free", difficulty, fresh: "1" } });
                    }
                  }}
                >
                  <Text style={styles.successBtnText}>Yeni Oyun</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                accessibilityRole="button"
                style={mode ? [styles.exitBtn, styles.exitDiscard, { backgroundColor: "#F3F4F6" }] : styles.successBtn}
                onPress={() => {
                  setSuccessVisible(false);
                  router.replace("/sudoku");
                }}
              >
                <Text style={mode ? styles.exitReturnText : styles.successBtnText}>{mode ? "Ana Ekran" : "Seviyelere Dön"}</Text>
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
              <Text style={styles.successBody}>{mode ? "Canların tükendi. Aynı bulmacayı yeniden deneyebilirsin." : "Canların tükendi. Bu seviyeyi yeniden deneyebilirsin."}</Text>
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
  controls: { flex: 1, minHeight: 0, gap: 8, width: "100%", maxWidth: 480, alignSelf: "center" },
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
  boardWrapper: { flex: 1, minWidth: 0, minHeight: 0, alignItems: "center", justifyContent: "flex-start", paddingTop: 2 },
  boardWrapperPortrait: { flex: 0, flexGrow: 0, width: "100%", maxWidth: 480, aspectRatio: 1, alignSelf: "center" },
  board: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 4,
    borderWidth: 2,
    borderColor: "#7A6258",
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
  cellPeer: {
    backgroundColor: "#FBF3EF",
  },
  cellSame: {
    backgroundColor: "#F3D5C9",
  },
  cellSelected: {
    backgroundColor: "#EBB9A6",
  },
  cellWrong: {
    backgroundColor: "#FEF2F2",
  },
  cellRightBorder: {
    borderRightWidth: 2,
    borderRightColor: "#7A6258",
  },
  cellBottomBorder: {
    borderBottomWidth: 2,
    borderBottomColor: "#7A6258",
  },
  cellText: { fontSize: 18, color: PRIMARY, fontWeight: "700" },
  cellFixed: { color: "#1F2937", fontWeight: "800" },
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
    minHeight: 58,
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingVertical: 6,
    alignItems: "center",
    justifyContent: "center",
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
  numbersCard: { flex: 1, minHeight: 0, gap: 8 },
  numbersRow: { flex: 1, flexDirection: "row", gap: 8, justifyContent: "center" },
  numberBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: "#EBCFC4",
    elevation: 2,
    shadowColor: "#7A3F30",
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  dotsRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", width: 30, gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#EAD9D2" },
  dotFilled: { backgroundColor: PRIMARY },
  dotActive: { backgroundColor: "rgba(255,255,255,0.35)" },
  dotFilledActive: { backgroundColor: "#FFFFFF" },
  numberBtnActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  numberBtnNote: { backgroundColor: "#FFF8F5", borderStyle: "dashed", borderColor: PRIMARY },
  numberBtnDone: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB", elevation: 0, shadowOpacity: 0 },
  numberText: { fontSize: 34, lineHeight: 38, color: PRIMARY, fontWeight: "800" },
  numberTextActive: { color: "#FFFFFF" },
  numberTextDone: { color: "#C0C6CF" },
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
  resultRow: { flexDirection: "row", gap: 10, marginBottom: 16, alignSelf: "stretch", justifyContent: "center" },
  resultItem: { flex: 1, maxWidth: 120, alignItems: "center", backgroundColor: "#FAF1ED", borderRadius: 14, paddingVertical: 10 },
  resultValue: { fontSize: 20, fontWeight: "800", color: PRIMARY },
  resultLabel: { fontSize: 10, fontWeight: "700", color: "#9A6A5C", marginTop: 2, letterSpacing: 0.5 },
});
