import GameDirections from "./GameDirections";
import AppHeader from "../AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "./GameHowTo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated as NativeAnimated, Dimensions, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const PRIMARY = "#a34a38";
const SNAKE_BEST_KEY = "@duyona_snake_best";
const { width: screenWidth } = Dimensions.get("window");
const CELL = 20;
const FOOD_SIZE = CELL - 6;
const FOOD_OFFSET = (CELL - FOOD_SIZE) / 2;
const DEFAULT_COLS = Math.max(10, Math.floor((screenWidth - 32) / CELL));
const SWIPE_THRESHOLD = 8;
const MAX_QUEUED_TURNS = 2;
const OPPOSITE = { UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT" };
const INIT_SNAKE = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
const INIT_FOOD = { x: Math.min(15, DEFAULT_COLS - 1), y: 5 };

const randFood = (snake, rows, cols) => {
  const safeRows = Math.max(1, Number(rows) || 1);
  const safeCols = Math.max(1, Number(cols) || 1);
  // A full board has nowhere to place another apple.
  if (snake.filter(segment => segment.x < safeCols && segment.y < safeRows).length >= safeRows * safeCols) return null;
  let food;
  do {
    food = { x: Math.floor(Math.random() * safeCols), y: Math.floor(Math.random() * safeRows) };
  } while (snake.some((segment) => segment.x === food.x && segment.y === food.y));
  return food;
};

const Segment = memo(function Segment({ index, frame, progress }) {
  const position = useAnimatedStyle(() => {
    const { from, to } = frame.value;
    const end = to[index];
    if (!end) return { opacity: 0 };
    const start = from[index] ?? from[from.length - 1];
    const fraction = progress.value;
    return {
      opacity: 1,
      transform: [
        { translateX: (start.x + (end.x - start.x) * fraction) * CELL },
        { translateY: (start.y + (end.y - start.y) * fraction) * CELL },
      ],
    };
  });

  return <Animated.View style={[snakeStyles.segment, index === 0 && snakeStyles.head, position]} />;
});

export default function SnakeGame({ onBack }) {
  const howTo = useGameHowTo("snake");
  const [snakeLength, setSnakeLength] = useState(INIT_SNAKE.length);
  const [food, setFood] = useState(INIT_FOOD);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [running, setRunning] = useState(false);
  const [pace, setPace] = useState(220);
  const [field, setField] = useState({ cols: DEFAULT_COLS, rows: 20 });

  const gameRef = useRef({ snake: INIT_SNAKE, food: INIT_FOOD, score: 0, direction: "RIGHT", turns: [], over: false });
  const bestRef = useRef(0);
  const rowsRef = useRef(20);
  const colsRef = useRef(DEFAULT_COLS);
  const [foodScale] = useState(() => new NativeAnimated.Value(1));
  const frame = useSharedValue({ from: INIT_SNAKE, to: INIT_SNAKE });
  const progress = useSharedValue(1);
  const swipeX = useSharedValue(0);
  const swipeY = useSharedValue(0);
  const swipeDirection = useSharedValue("");

  const moveSegments = useCallback((from, to, duration) => {
    scheduleOnUI(() => {
      "worklet";
      frame.value = { from, to };
      progress.value = duration ? 0 : 1;
      if (duration) progress.value = withTiming(1, { duration, easing: Easing.linear });
    });
  }, [frame, progress]);

  useEffect(() => {
    let active = true;

    const loadBest = async () => {
      const localBest = parseInt((await AsyncStorage.getItem(SNAKE_BEST_KEY)) || "0", 10) || 0;
      const remoteBest = await fetchGameBestScore("snake");
      if (!active) return;
      const mergedBest = Math.max(localBest, remoteBest, bestRef.current);
      bestRef.current = mergedBest;
      setBest(mergedBest);

      if (mergedBest > localBest) {
        AsyncStorage.setItem(SNAKE_BEST_KEY, String(mergedBest));
      }

      if (localBest > remoteBest) {
        syncGameBestScore("snake", localBest, { source: "mobile" });
      }
    };

    loadBest();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    StatusBar.setBackgroundColor("#ffffff");
    StatusBar.setBarStyle("dark-content");
    return () => {
      StatusBar.setBackgroundColor("#f8f6f6");
      StatusBar.setBarStyle("dark-content");
    };
  }, []);

  useEffect(() => {
    const pulse = NativeAnimated.loop(
      NativeAnimated.sequence([
        NativeAnimated.timing(foodScale, { toValue: 1.3, duration: 400, useNativeDriver: true, isInteraction: false }),
        NativeAnimated.timing(foodScale, { toValue: 1, duration: 400, useNativeDriver: true, isInteraction: false }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [foodScale]);

  const onGameAreaLayout = (event) => {
    const { width, height } = event.nativeEvent.layout;
    const cols = Math.floor(width / CELL);
    const rows = Math.floor(height / CELL);
    if (cols < 1 || rows < 1) return;
    colsRef.current = cols;
    rowsRef.current = rows;
    // Oyun alanı tam hücre katlarında çizilir: duvar, görünen kenarla aynı yerde olur.
    setField((prev) => (prev.cols === cols && prev.rows === rows ? prev : { cols, rows }));

    const game = gameRef.current;
    if (game.food && (game.food.x >= cols || game.food.y >= rows)) {
      game.food = randFood(game.snake, rows, cols);
      setFood(game.food);
    }
  };

  const tick = useCallback((duration) => {
    const game = gameRef.current;
    if (game.over) return;
    const previous = game.snake;
    const head = previous[0];
    game.direction = game.turns.shift() ?? game.direction;
    const direction = game.direction;
    const next = {
      x: direction === "LEFT" ? head.x - 1 : direction === "RIGHT" ? head.x + 1 : head.x,
      y: direction === "UP" ? head.y - 1 : direction === "DOWN" ? head.y + 1 : head.y,
    };
    const cols = colsRef.current;
    const rows = rowsRef.current;

    if (
      next.x < 0 || next.x >= cols || next.y < 0 || next.y >= rows ||
      previous.some(segment => segment.x === next.x && segment.y === next.y)
    ) {
      game.over = true;
      setGameOver(true);
      setRunning(false);
      return;
    }

    const ate = next.x === game.food?.x && next.y === game.food?.y;
    game.snake = [next, ...previous.slice(0, ate ? undefined : -1)];
    moveSegments(previous, game.snake, duration);
    if (!ate) return;

    game.score += 10;
    setScore(game.score);
    setSnakeLength(game.snake.length);
    if (game.score > bestRef.current) {
      bestRef.current = game.score;
      setBest(game.score);
      AsyncStorage.setItem(SNAKE_BEST_KEY, String(game.score));
      syncGameBestScore("snake", game.score, { source: "mobile", last_score: game.score });
    }

    game.food = randFood(game.snake, rows, cols);
    setFood(game.food);
    if (!game.food) {
      game.over = true;
      setGameOver(true);
      setRunning(false);
    }
  }, [moveSegments]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => tick(pace), pace);
    return () => clearInterval(timer);
  }, [running, tick, pace]);

  const reset = () => {
    const nextFood = randFood(INIT_SNAKE, rowsRef.current, colsRef.current);
    gameRef.current = { snake: INIT_SNAKE, food: nextFood, score: 0, direction: "RIGHT", turns: [], over: false };
    moveSegments(INIT_SNAKE, INIT_SNAKE, 0);
    setSnakeLength(INIT_SNAKE.length);
    setFood(nextFood);
    setScore(0);
    setGameOver(false);
    setRunning(false);
  };

  const queueDirection = useCallback((direction) => {
    const game = gameRef.current;
    if (game.over) return;
    const lastDirection = game.turns.at(-1) ?? game.direction;
    if (direction === OPPOSITE[lastDirection]) return;
    if (direction !== lastDirection && game.turns.length < MAX_QUEUED_TURNS) {
      game.turns.push(direction);
    }
    setRunning(true);
  }, []);

  const swipe = useMemo(() => Gesture.Pan()
    .enabled(!gameOver)
    .minDistance(SWIPE_THRESHOLD)
    .maxPointers(1)
    .shouldCancelWhenOutside(false)
    .onBegin(() => {
      swipeX.value = 0;
      swipeY.value = 0;
      swipeDirection.value = "";
    })
    .onUpdate(({ translationX, translationY }) => {
      const deltaX = translationX - swipeX.value;
      const deltaY = translationY - swipeY.value;
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD) return;
      swipeX.value = translationX;
      swipeY.value = translationY;

      const direction = Math.abs(deltaX) > Math.abs(deltaY)
        ? (deltaX > 0 ? "RIGHT" : "LEFT")
        : (deltaY > 0 ? "DOWN" : "UP");
      if (direction === swipeDirection.value) return;
      swipeDirection.value = direction;
      scheduleOnRN(queueDirection, direction);
    }), [gameOver, queueDirection, swipeDirection, swipeX, swipeY]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={snakeStyles.safeArea} edges={["top", "bottom", "left", "right"]}>
        <GestureDetector gesture={swipe}>
          <View style={snakeStyles.screen}>
            <View >
              <AppHeader title="Yılan Oyunu" subtitle="Kaydır, yön ver ve ritmi koru" showBack onBackPress={onBack} rightContent={<><View style={snakeStyles.scoreRow}>
                  <View style={snakeStyles.scoreBadge}>
                    <Text style={snakeStyles.scoreLbl}>PUAN</Text>
                    <Text style={snakeStyles.scoreText}>{score}</Text>
                  </View>
                  <View style={snakeStyles.scoreBadgeMuted}>
                    <Text style={snakeStyles.scoreLblMuted}>EN İYİ</Text>
                    <Text style={snakeStyles.scoreTextMuted}>{best}</Text>
                  </View>
                </View></>} />
            </View>

            <View style={snakeStyles.content}>
              <View style={snakeStyles.infoStrip}>
                <View style={snakeStyles.infoPill}>
                  <MaterialIcons name="swipe" size={15} color={PRIMARY} />
                  <Text style={snakeStyles.infoText}>Kaydır veya yön düğmelerini kullan</Text>
                </View>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Nasıl oynanır" onPress={howTo.open} style={snakeStyles.howToLink} activeOpacity={0.7}>
                  <MaterialIcons name="help-outline" size={16} color={PRIMARY} />
                  <Text style={snakeStyles.howToLinkText}>Nasıl oynanır?</Text>
                </TouchableOpacity>
                <GameHowTo gameKey="snake" visible={howTo.visible} onClose={howTo.close} />
              </View>

              <View style={snakeStyles.gameCard}>
                <View style={snakeStyles.gameArea} onLayout={onGameAreaLayout}>
                  <View style={[snakeStyles.playfield, { width: field.cols * CELL, height: field.rows * CELL }]} testID="snake-playfield">
                    {Array.from({ length: snakeLength }, (_, index) => (
                      <Segment key={index} index={index} frame={frame} progress={progress} />
                    ))}

                    {food && <NativeAnimated.View
                      style={[
                        snakeStyles.food,
                        {
                          left: food.x * CELL + FOOD_OFFSET,
                          top: food.y * CELL + FOOD_OFFSET,
                          transform: [{ scale: foodScale }],
                        },
                      ]}
                    />}
                  </View>

                  {!running || gameOver ? (
                    <View style={snakeStyles.overlay}>
                      <View style={snakeStyles.overlayCard}>
                        {gameOver ? (
                          <>
                            <Text style={snakeStyles.overlayTitle}>Oyun Bitti</Text>
                            <Text style={snakeStyles.overlayScore}>Skor: {score}</Text>
                            <TouchableOpacity style={snakeStyles.btn} onPress={reset}>
                              <Text style={snakeStyles.btnText}>Tekrar Oyna</Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <>
                            <Text style={snakeStyles.overlayTitle}>Yemi topla, yönünü seç</Text>
                            <Text style={snakeStyles.overlayHint}>Yemi topla. Duvarlara ve kendine çarpma.</Text>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yılanı başlat" style={snakeStyles.btn} onPress={() => setRunning(true)}><Text style={snakeStyles.btnText}>Oynamaya başla</Text></TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>
                  ) : null}
                </View>
              </View>
              <View style={snakeStyles.paceRow}>{[[220, "Rahat"], [160, "Normal"]].map(([value, label]) => <TouchableOpacity key={value} accessibilityRole="radio" accessibilityLabel={`${label} hız`} accessibilityState={{ checked: pace === value }} onPress={() => { setRunning(false); setPace(value); }} style={[snakeStyles.controlButton, pace === value && snakeStyles.selectedPace]}><Text style={snakeStyles.controlText}>{label}</Text></TouchableOpacity>)}</View>
              <GameDirections onDirection={direction => queueDirection(direction.toUpperCase())} disabled={gameOver} />
              <View style={snakeStyles.playControls}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={running ? "Yılanı duraklat" : "Yılanı başlat"} disabled={gameOver} onPress={() => setRunning(value => !value)} style={snakeStyles.controlButton}><Text style={snakeStyles.controlText}>{running ? "Duraklat" : "Devam et"}</Text></TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yeni yılan oyunu" onPress={reset} style={snakeStyles.controlButton}><Text style={snakeStyles.controlText}>Yeniden başla</Text></TouchableOpacity>
              </View>
            </View>
          </View>
        </GestureDetector>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const snakeStyles = StyleSheet.create({
  paceRow: { flexDirection: "row", gap: 8 },
  selectedPace: { backgroundColor: "#F7E7E0", borderWidth: 1, borderColor: "#EFD8CF" },
  playControls: { flexDirection: "row", gap: 8 },
  controlButton: { flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: "#F8F8F8", alignItems: "center", justifyContent: "center" },
  controlText: { color: PRIMARY, fontSize: 13, fontWeight: "600" },
  safeArea: { flex: 1, backgroundColor: "#FFFFFF" },
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#ECEFF3",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#DCE2EA",
  },
  titleWrap: {
    flex: 1,
    paddingHorizontal: 12,
  },
  topTitle: { color: "#111827", fontSize: 17, fontWeight: "800" },
  topSubtitle: { color: "#8A94A6", fontSize: 12, marginTop: 2, fontWeight: "600" },
  scoreRow: {
    flexDirection: "row",
    gap: 8,
  },
  scoreBadge: {
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  scoreBadgeMuted: {
    backgroundColor: "#F6F7F9",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  scoreLbl: { color: "rgba(255,255,255,0.72)", fontSize: 9, fontWeight: "700", letterSpacing: 0.5 },
  scoreLblMuted: { color: "#8A94A6", fontSize: 9, fontWeight: "700", letterSpacing: 0.5 },
  scoreText: { color: "white", fontWeight: "800", fontSize: 15 },
  scoreTextMuted: { color: "#111827", fontWeight: "800", fontSize: 15 },
  content: {
    flex: 1,
    padding: 12,
    paddingTop: 8,
    gap: 8,
  },
  infoStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  howToLink: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 6, paddingHorizontal: 4 },
  howToLinkText: { fontSize: 12, fontWeight: "700", color: PRIMARY },
  infoPill: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF4ED",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#F5DDCF",
  },
  infoText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#A95B35",
  },
  gameCard: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 18,
    // Keep the rectangular grid inside the card's rounded clipping boundary.
    padding: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#1F2937",
  },
  gameArea: { flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  playfield: { backgroundColor: "#05070B", borderRadius: 6, overflow: "hidden" },
  segment: {
    position: "absolute",
    width: CELL - 3,
    height: CELL - 3,
    borderRadius: 6,
    backgroundColor: "#F08A57",
  },
  head: { backgroundColor: PRIMARY, borderRadius: 8, width: CELL - 1, height: CELL - 1 },
  food: {
    position: "absolute",
    width: FOOD_SIZE,
    height: FOOD_SIZE,
    borderRadius: CELL,
    backgroundColor: "#f59e0b",
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.72)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  overlayCard: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "rgba(17,24,39,0.94)",
    borderRadius: 24,
    paddingVertical: 24,
    paddingHorizontal: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  overlayTitle: { fontSize: 21, fontWeight: "700", color: "white", textAlign: "center" },
  overlayScore: { fontSize: 19, fontWeight: "700", color: "#FDBA74", marginTop: 8 },
  overlayHint: { fontSize: 14, color: "rgba(255,255,255,0.72)", marginTop: 10, textAlign: "center" },
  overlayWish: { fontSize: 12, color: "rgba(255,255,255,0.48)", marginTop: 6, textAlign: "center" },
  btn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
  btnText: { color: "white", fontWeight: "700", fontSize: 16 },
});
