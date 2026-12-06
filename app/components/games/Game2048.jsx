import GameDirections from "./GameDirections";
import AppHeader from "../AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "./GameHowTo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, StatusBar, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";
import { continueGame, createGame, GRID_SIZE, moveGame } from "../../src/lib/game2048";

const BEST_KEY = "@duyona_2048_best";
const PRIMARY = "#A34A38";
const CELL_GAP = 8;
const SLIDE_DURATION = 115;
const randomTile = () => ({ position: Math.random(), value: Math.random() });
const newGame = (best = 0) => createGame(randomTile(), randomTile(), best);
const TILE_COLORS = {
  2: ["#F1E6DA", "#58493F"], 4: ["#E8CDB4", "#49382D"],
  8: ["#B95F43", "#FFFFFF"], 16: ["#A34A38", "#FFFFFF"],
  32: ["#8B3F37", "#FFFFFF"], 64: ["#72322F", "#FFFFFF"],
  128: ["#674745", "#FFFFFF"], 256: ["#735230", "#FFFFFF"],
  512: ["#85612E", "#FFFFFF"], 1024: ["#665237", "#FFFFFF"],
  2048: ["#376551", "#FFFFFF"],
};

function Tile({ value, fontSize, style }) {
  const [backgroundColor, color] = TILE_COLORS[value] || ["#263C35", "#FFFFFF"];
  const digits = String(value).length;
  return (
    <Animated.View style={[styles.tile, { backgroundColor }, style]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} maxFontSizeMultiplier={1.2}
        style={[styles.tileText, { color, fontSize: fontSize * (digits >= 5 ? 0.65 : digits === 4 ? 0.75 : digits === 3 ? 0.9 : 1) }]}>
        {value}
      </Text>
    </Animated.View>
  );
}

function SlidingTiles({ transition, cellSize, fontSize }) {
  const { nextGame, progress } = transition;
  const step = cellSize + CELL_GAP;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.tileLayer}>
      {nextGame.tileMoves.map(({ fromRow, fromCol, toRow, toCol, value }) => {
        const dx = (toCol - fromCol) * step;
        const dy = (toRow - fromRow) * step;
        return (
          <Tile
            key={fromRow * GRID_SIZE + fromCol}
            value={value}
            fontSize={fontSize}
            style={{
              left: CELL_GAP + fromCol * step,
              top: CELL_GAP + fromRow * step,
              width: cellSize,
              height: cellSize,
              transform: [
                { translateX: dx ? progress.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) : 0 },
                { translateY: dy ? progress.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) : 0 },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

export default function Game2048({ onBack }) {
  const howTo = useGameHowTo("2048");
  const window = useWindowDimensions();
  const [game, setGame] = useState(() => newGame());
  const [transition, setTransition] = useState(null);
  const gameRef = useRef(game);
  const transitionRef = useRef(null);
  const pendingMoves = useRef([]);
  const [boardSpace, setBoardSpace] = useState({ width: window.width - 32, height: window.height - 300 });
  const [contentSpace, setContentSpace] = useState({ width: window.width, height: window.height - 52 });
  const landscape = contentSpace.width > contentSpace.height;
  const boardSize = Math.max(0, Math.min(boardSpace.width, boardSpace.height, 440));
  const cellSize = Math.max(0, (boardSize - CELL_GAP * (GRID_SIZE + 1)) / GRID_SIZE);
  const fontSize = Math.min(34, Math.max(14, cellSize * 0.5));
  const highest = Math.max(...game.board.flat());
  const measure = setter => ({ nativeEvent: { layout: { width, height } } }) => {
    setter(prev => prev.width === width && prev.height === height ? prev : { width, height });
  };

  const commitGame = useCallback(nextGame => {
    gameRef.current = nextGame;
    setGame(nextGame);
  }, []);

  useEffect(() => {
    StatusBar.setBackgroundColor("#FFFFFF");
    StatusBar.setBarStyle("dark-content");
  }, []);

  useEffect(() => {
    let active = true;
    const loadBest = async () => {
      let local = 0;
      try { local = Number(await AsyncStorage.getItem(BEST_KEY)) || 0; } catch { /* Continue offline. */ }
      const remote = await fetchGameBestScore("2048").catch(() => 0);
      if (active) {
        const current = gameRef.current;
        const bestScore = Math.max(current.bestScore, local, remote);
        if (bestScore !== current.bestScore) commitGame({ ...current, bestScore });
      }
    };
    loadBest();
    return () => { active = false; };
  }, [commitGame]);

  useEffect(() => {
    if (game.bestScore <= 0) return;
    AsyncStorage.setItem(BEST_KEY, String(game.bestScore)).catch(() => {});
    syncGameBestScore("2048", game.bestScore, { source: "mobile" });
  }, [game.bestScore]);

  const playNextMove = useCallback(() => {
    const current = gameRef.current;
    while (current.status === "playing" && pendingMoves.current.length) {
      const direction = pendingMoves.current.shift();
      const nextGame = moveGame(current, direction, randomTile());
      if (nextGame === current) continue;

      if (nextGame.moves !== current.moves) {
        const slide = { nextGame, progress: new Animated.Value(0) };
        transitionRef.current = slide;
        setTransition(slide);
        return;
      }

      commitGame(nextGame);
      break;
    }

    pendingMoves.current.length = 0;
    transitionRef.current = null;
    setTransition(null);
  }, [commitGame]);

  useEffect(() => {
    if (!transition) return;
    const animation = Animated.timing(transition.progress, {
      toValue: 1,
      duration: SLIDE_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    let active = true;
    animation.start(({ finished }) => {
      if (!finished || !active || transitionRef.current !== transition) return;
      const next = transition.nextGame;
      commitGame({ ...next, bestScore: Math.max(next.bestScore, gameRef.current.bestScore) });
      playNextMove();
    });
    return () => {
      active = false;
      animation.stop();
    };
  }, [commitGame, playNextMove, transition]);

  const restart = useCallback(() => {
    pendingMoves.current.length = 0;
    transitionRef.current = null;
    setTransition(null);
    commitGame(newGame(gameRef.current.bestScore));
  }, [commitGame]);
  const handleMove = useCallback(direction => {
    if (gameRef.current.status !== "playing") return;
    pendingMoves.current.push(direction);
    if (!transitionRef.current) playNextMove();
  }, [playNextMove]);
  const onSwipeEnd = useCallback(({ translationX: dx, translationY: dy }, success) => {
    if (!success || Math.max(Math.abs(dx), Math.abs(dy)) < 20) return;
    handleMove(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up");
  }, [handleMove]);
  const swipe = useMemo(() => Gesture.Pan().runOnJS(true).enabled(game.status === "playing")
    .minDistance(20).maxPointers(1).shouldCancelWhenOutside(false).onEnd(onSwipeEnd), [game.status, onSwipeEnd]);

  const dashboard = <View style={styles.dashboard}>
    <View style={styles.goalRow}>
      <View><Text style={styles.eyebrow}>HER HAMLEDE BİR ADIM</Text><Text style={styles.goalTitle}>Hedefin 2048</Text></View>
      <View style={styles.goalBadge}><MaterialIcons name="emoji-events" size={22} color={PRIMARY} /></View>
    </View>
    <View style={styles.scoreRow}>
      <View style={[styles.scoreBox, styles.scorePrimary]}><Text style={styles.scoreLabelLight}>PUAN</Text><Text testID="game-2048-score" style={styles.scoreValueLight}>{game.score}</Text></View>
      <View style={styles.scoreBox}><Text style={styles.scoreLabel}>EN İYİ</Text><Text style={styles.scoreValue}>{game.bestScore}</Text></View>
      <View style={styles.scoreBox}><Text style={styles.scoreLabel}>EN BÜYÜK</Text><Text style={styles.scoreValue}>{highest}</Text></View>
    </View>
    <View style={styles.moveRow}><Text style={styles.moveText}>{game.moves} hamle</Text><Text accessibilityLiveRegion="polite" style={styles.gain}>{game.lastGain ? `+${game.lastGain} puan` : "İlk birleşme seni bekliyor"}</Text></View>
  </View>;
  const help = <View style={styles.help}>
    <View style={styles.helpRow}><MaterialIcons name="swipe" size={20} color={PRIMARY} /><Text style={styles.helpTitle}>Kaydır veya yön düğmelerine dokun.</Text></View>
    {!landscape && contentSpace.height >= 560 && <Text style={styles.helpText}>Aynı sayıları birleştir. Yön düğmeleriyle de oynayabilirsin.</Text>}
    <GameDirections onDirection={handleMove} disabled={game.status !== "playing"} />
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yeni Oyun" style={styles.newGameButton} onPress={restart}>
      <MaterialIcons name="refresh" size={18} color={PRIMARY} /><Text style={styles.newGameText}>Yeni Oyun</Text>
    </TouchableOpacity>
  </View>;
  const board = <View testID="game-2048-board-area" style={styles.boardArea} onLayout={measure(setBoardSpace)}>
    <GestureDetector gesture={swipe}>
      <View testID="game-2048-board" style={[styles.board, { width: boardSize, height: boardSize }]}>
        {game.board.map((row, r) => <View key={r} style={styles.boardRow}>
          {row.map((value, c) => (
            <View key={c} accessible accessibilityLabel={`${r + 1}. satır, ${c + 1}. sütun, ${value || "boş"}`} style={styles.cell}>
              {!transition && !!value && <Tile value={value} fontSize={fontSize} style={styles.fillCell} />}
            </View>
          ))}
        </View>)}
        {transition && <SlidingTiles transition={transition} cellSize={cellSize} fontSize={fontSize} />}
        {game.status !== "playing" && <View style={styles.overlay}>
          <View style={styles.resultCard}>
            <Text accessibilityRole="header" style={styles.resultTitle}>{game.status === "won" ? "2048'e ulaştın!" : "Hamle kalmadı"}</Text>
            <Text style={styles.resultText}>{game.status === "won" ? "Harika bir birleşme. İstersen daha da büyüt." : "Yeni bir oyunla yeniden deneyebilirsin."}</Text>
            <Text style={styles.resultScore}>{game.score} puan</Text>
            {game.status === "won" && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Devam Et" style={styles.primaryButton} onPress={() => commitGame(continueGame(gameRef.current))}><Text style={styles.primaryButtonText}>Devam Et</Text></TouchableOpacity>}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Tekrar Oyna" style={game.status === "lost" ? styles.primaryButton : styles.resultSecondary} onPress={restart}>
              <Text style={game.status === "lost" ? styles.primaryButtonText : styles.newGameText}>Yeni Oyun</Text>
            </TouchableOpacity>
          </View>
        </View>}
      </View>
    </GestureDetector>
  </View>;

  return <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
    <AppHeader title="2048" subtitle="Zihnine küçük bir mola" showBack onBackPress={onBack} rightContent={<HowToButton onPress={howTo.open} />} />
    <GameHowTo gameKey="2048" visible={howTo.visible} onClose={howTo.close} />
    <View testID="game-2048-content" onLayout={measure(setContentSpace)} style={[styles.content, landscape && styles.landscape]}>
      {landscape ? <>{board}<View style={[styles.sidePanel, { width: Math.min(300, contentSpace.width * 0.42) }]}>{dashboard}{help}</View></> : <>{dashboard}{board}{help}</>}
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { flex: 1, minHeight: 0, padding: 12, gap: 12, backgroundColor: "#FFFFFF" },
  landscape: { flexDirection: "row" },
  sidePanel: { justifyContent: "space-between", gap: 8 },
  dashboard: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 8 },
  goalRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  eyebrow: { fontSize: 9, fontWeight: "700", letterSpacing: 1, color: "#8C776A" },
  goalTitle: { fontSize: 20, fontWeight: "700", color: "#1F2937", marginTop: 3 },
  goalBadge: { width: 40, height: 40, borderRadius: 14, backgroundColor: "#F5E5DD", alignItems: "center", justifyContent: "center" },
  scoreRow: { flexDirection: "row", gap: 8 },
  scoreBox: { flex: 1, minWidth: 0, borderRadius: 14, backgroundColor: "#F7F3EF", paddingHorizontal: 10, paddingVertical: 8 },
  scorePrimary: { backgroundColor: PRIMARY },
  scoreLabel: { color: "#6D584C", fontSize: 9, fontWeight: "700", letterSpacing: 0.6 },
  scoreLabelLight: { color: "#FFE6DB", fontSize: 9, fontWeight: "700", letterSpacing: 0.6 },
  scoreValue: { color: "#3F302A", fontSize: 21, fontWeight: "700", marginTop: 2 },
  scoreValueLight: { color: "#FFFFFF", fontSize: 21, fontWeight: "700", marginTop: 2 },
  moveRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  moveText: { fontSize: 11, color: "#77665D" },
  gain: { fontSize: 11, color: PRIMARY, fontWeight: "700" },
  boardArea: { flex: 1, minWidth: 0, minHeight: 0, alignItems: "center", justifyContent: "center" },
  board: { padding: CELL_GAP, gap: CELL_GAP, backgroundColor: "#D8C6B9", borderRadius: 18 },
  boardRow: { flex: 1, flexDirection: "row", gap: CELL_GAP },
  cell: { flex: 1, minWidth: 0, borderRadius: 10, backgroundColor: "#C7B4A6" },
  tileLayer: { ...StyleSheet.absoluteFill },
  fillCell: { ...StyleSheet.absoluteFill },
  tile: { position: "absolute", alignItems: "center", justifyContent: "center", borderRadius: 10 },
  tileText: { fontWeight: "800", fontVariant: ["tabular-nums"] },
  help: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 6 },
  helpRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  helpTitle: { fontSize: 13, color: "#4C3D34", fontWeight: "700" },
  helpText: { fontSize: 11, lineHeight: 16, color: "#77665D" },
  newGameButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 12, borderWidth: 1, borderColor: "#DFCEC2", marginTop: 4, backgroundColor: "#FFFFFF" },
  newGameText: { color: PRIMARY, fontWeight: "700", fontSize: 13 },
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(251,248,245,0.94)", borderRadius: 18, alignItems: "center", justifyContent: "center", padding: 12 },
  resultCard: { width: "100%", maxWidth: 300, alignItems: "center", gap: 6 },
  resultTitle: { fontSize: 20, fontWeight: "800", color: "#3F302A", textAlign: "center" },
  resultText: { fontSize: 11, color: "#6D584C", textAlign: "center" },
  resultScore: { fontSize: 16, fontWeight: "700", color: PRIMARY },
  primaryButton: { minHeight: 44, width: "100%", alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: PRIMARY },
  primaryButtonText: { fontWeight: "700", color: "#FFFFFF", fontSize: 14 },
  resultSecondary: { minHeight: 32, justifyContent: "center" },
});
