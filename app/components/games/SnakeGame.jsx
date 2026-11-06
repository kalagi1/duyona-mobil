import GameDirections from "./GameDirections";
import AppHeader from "../AppHeader";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Animated, Dimensions, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const PRIMARY = "#a34a38";
const SNAKE_BEST_KEY = "@duyona_snake_best";
const { width: screenWidth } = Dimensions.get("window");
const CELL = 20;
const FOOD_SIZE = CELL - 6;
const FOOD_OFFSET = (CELL - FOOD_SIZE) / 2;
const DEFAULT_COLS = Math.max(10, Math.floor((screenWidth - 32) / CELL));
const SWIPE_THRESHOLD = 6;
const OPPOSITE = { UP: "DOWN", DOWN: "UP", LEFT: "RIGHT", RIGHT: "LEFT" };
const INIT_SNAKE = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
const INIT_FOOD = { x: Math.min(15, DEFAULT_COLS - 1), y: 5 };

const randFood = (snake, rows, cols) => {
  const safeRows = Math.max(1, Number(rows) || 1);
  const safeCols = Math.max(1, Number(cols) || 1);
  let food;
  do {
    food = { x: Math.floor(Math.random() * safeCols), y: Math.floor(Math.random() * safeRows) };
  } while (snake.some((segment) => segment.x === food.x && segment.y === food.y));
  return food;
};

const Segment = memo(function Segment({ x, y, isHead }) {
  return (
    <Animated.View
      style={[
        snakeStyles.segment,
        isHead && snakeStyles.head,
        { transform: [{ translateX: x }, { translateY: y }] },
      ]}
    />
  );
});

export default function SnakeGame({ onBack }) {
  const [snake, setSnake] = useState(INIT_SNAKE);
  const [food, setFood] = useState(INIT_FOOD);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [running, setRunning] = useState(false);

  const [pace, setPace] = useState(220);

  const rowsRef = useRef(20);
  const colsRef = useRef(DEFAULT_COLS);
  const dirRef = useRef("RIGHT");
  const intervalRef = useRef(null);
  const foodScale = useRef(new Animated.Value(1)).current;
  const animPool = useRef([]);
  const prevLenRef = useRef(INIT_SNAKE.length);
  const queuedDirRef = useRef("RIGHT");
  const gestureAnchorRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let active = true;

    const loadBest = async () => {
      const localBest = parseInt((await AsyncStorage.getItem(SNAKE_BEST_KEY)) || "0", 10) || 0;
      const remoteBest = await fetchGameBestScore("snake");
      const mergedBest = Math.max(localBest, remoteBest);

      if (!active) return;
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
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(foodScale, { toValue: 1.3, duration: 400, useNativeDriver: true }),
        Animated.timing(foodScale, { toValue: 1, duration: 400, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [food, foodScale]);

  const getAnim = useCallback((index) => {
    while (animPool.current.length <= index) {
      animPool.current.push({ x: new Animated.Value(0), y: new Animated.Value(0) });
    }
    return animPool.current[index];
  }, []);

  useEffect(() => {
    INIT_SNAKE.forEach((segment, index) => {
      getAnim(index).x.setValue(segment.x * CELL);
      getAnim(index).y.setValue(segment.y * CELL);
    });
  }, [getAnim]);

  const onGameAreaLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    const height = event.nativeEvent.layout.height;
    colsRef.current = Math.max(1, Math.floor(width / CELL));
    rowsRef.current = Math.floor(height / CELL);
    setFood((current) => {
      const insideBounds =
        current &&
        current.x >= 0 &&
        current.x < colsRef.current &&
        current.y >= 0 &&
        current.y < rowsRef.current;
      return insideBounds ? current : randFood(snake, rowsRef.current, colsRef.current);
    });
  };

  const syncAnims = useCallback((newSnake, prevSnake) => {
    newSnake.forEach((segment, index) => {
      const anim = getAnim(index);
      if (index >= prevLenRef.current) {
        const tail = prevSnake[prevSnake.length - 1];
        anim.x.setValue(tail.x * CELL);
        anim.y.setValue(tail.y * CELL);
      }
      Animated.timing(anim.x, {
        toValue: segment.x * CELL,
        duration: pace * 0.6,
        useNativeDriver: true,
      }).start();
      Animated.timing(anim.y, {
        toValue: segment.y * CELL,
        duration: pace * 0.6,
        useNativeDriver: true,
      }).start();
    });
    prevLenRef.current = newSnake.length;
  }, [getAnim, pace]);

  const tick = useCallback(() => {
    setSnake((prev) => {
      const head = prev[0];
      if (queuedDirRef.current && dirRef.current !== OPPOSITE[queuedDirRef.current]) {
        dirRef.current = queuedDirRef.current;
      }
      const direction = dirRef.current;
      const next = {
        x: direction === "LEFT" ? head.x - 1 : direction === "RIGHT" ? head.x + 1 : head.x,
        y: direction === "UP" ? head.y - 1 : direction === "DOWN" ? head.y + 1 : head.y,
      };

      if (
        next.x < 0 ||
        next.x >= colsRef.current ||
        next.y < 0 ||
        next.y >= rowsRef.current ||
        prev.some((segment) => segment.x === next.x && segment.y === next.y)
      ) {
        setGameOver(true);
        setRunning(false);
        return prev;
      }

      const ate = next.x === food.x && next.y === food.y;
      const newSnake = [next, ...prev.slice(0, ate ? undefined : prev.length - 1)];

      if (ate) {
        setScore((current) => {
          const nextScore = current + 10;
          setBest((currentBest) => {
            if (nextScore > currentBest) {
              AsyncStorage.setItem(SNAKE_BEST_KEY, String(nextScore));
              syncGameBestScore("snake", nextScore, { source: "mobile", last_score: nextScore });
              return nextScore;
            }
            return currentBest;
          });
          return nextScore;
        });
        setFood(randFood(newSnake, rowsRef.current, colsRef.current));
      }

      syncAnims(newSnake, prev);
      return newSnake;
    });
  }, [food, syncAnims]);

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(tick, pace);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, tick, pace]);

  const reset = () => {
    INIT_SNAKE.forEach((segment, index) => {
      getAnim(index).x.setValue(segment.x * CELL);
      getAnim(index).y.setValue(segment.y * CELL);
    });
    prevLenRef.current = INIT_SNAKE.length;
    setSnake(INIT_SNAKE);
    setFood(randFood(INIT_SNAKE, rowsRef.current, colsRef.current));
    dirRef.current = "RIGHT";
    queuedDirRef.current = "RIGHT";
    setScore(0);
    setGameOver(false);
    setRunning(false);
  };

  const queueDirection = useCallback((newDir) => {
    if (!newDir) return;
    const lastDir = queuedDirRef.current || dirRef.current;
    if (newDir === lastDir) { if (!running && !gameOver) setRunning(true); return; }
    if (newDir === OPPOSITE[lastDir]) return;
    queuedDirRef.current = newDir;
    if (!running && !gameOver) setRunning(true);
  }, [gameOver, running]);

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .minDistance(1)
    .onBegin(() => {
      gestureAnchorRef.current = { x: 0, y: 0 };
    })
    .onUpdate((event) => {
      const { translationX, translationY } = event;
      const deltaX = translationX - gestureAnchorRef.current.x;
      const deltaY = translationY - gestureAnchorRef.current.y;
      if (Math.abs(deltaX) < SWIPE_THRESHOLD && Math.abs(deltaY) < SWIPE_THRESHOLD) return;
      const newDir =
        Math.abs(deltaX) > Math.abs(deltaY)
          ? deltaX > 0
            ? "RIGHT"
            : "LEFT"
          : deltaY > 0
            ? "DOWN"
            : "UP";
      gestureAnchorRef.current = { x: translationX, y: translationY };
      queueDirection(newDir);
    });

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
              </View>

              <View style={snakeStyles.gameCard}>
                <View style={snakeStyles.gameArea} onLayout={onGameAreaLayout}>
                  {snake.map((_, index) => {
                    const anim = getAnim(index);
                    return <Segment key={index} x={anim.x} y={anim.y} isHead={index === 0} />;
                  })}

                  <Animated.View
                    style={[
                      snakeStyles.food,
                      {
                        left: food.x * CELL + FOOD_OFFSET,
                        top: food.y * CELL + FOOD_OFFSET,
                        transform: [{ scale: foodScale }],
                      },
                    ]}
                  />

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
    alignItems: "flex-start",
  },
  infoPill: {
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
  gameArea: { flex: 1, overflow: "hidden" },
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
