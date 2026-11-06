import AppHeader from "../AppHeader";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { Animated, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const PRIMARY = "#A34A38";
const SYMBOLS = [
  { icon: "leaf-outline", label: "Yaprak", set: "ion" },
  { icon: "moon-outline", label: "Ay", set: "ion" },
  { icon: "star-outline", label: "Yıldız", set: "ion" },
  { icon: "water-outline", label: "Damla", set: "ion" },
  { icon: "flower-outline", label: "Çiçek", set: "ion" },
  { icon: "feather", label: "Tüy", set: "mci" },
  { icon: "sunny-outline", label: "Güneş", set: "ion" },
  { icon: "heart-outline", label: "Kalp", set: "ion" },
];
const COLS = 4;
const GAP = 10;
const MAX_CELL = 100;
const BOARD_PADDING = 12;
const CONFETTI_COLORS = [PRIMARY, "#FDBA74", "#FFFFFF", "#F08A57"];
const CONFETTI_COUNT = 24;

const BEST_MOVES_KEY = "@duyona_memory_best_moves";
const BEST_TIME_KEY = "@duyona_memory_best_time";
const BEST_SCORE_KEY = "@duyona_memory_best_score";

const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const buildDeck = () =>
  shuffle([...SYMBOLS, ...SYMBOLS]).map((symbol) => ({ symbol, matched: false }));

const buildConfettiConfig = () =>
  Array.from({ length: CONFETTI_COUNT }, () => ({
    left: Math.random() * 92,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    delay: Math.random() * 250,
    duration: 900 + Math.random() * 500,
    size: 6 + Math.random() * 6,
    rotateDeg: 360 + Math.random() * 360,
  }));

const formatTime = (totalSeconds) => {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
};

function MemoryCard({ symbol, matched, revealed, position, cellSize, flipAnim, scaleAnim, glowAnim, onPress, disabled }) {
  const backRotate = flipAnim.interpolate({ inputRange: [0, 180], outputRange: ["0deg", "180deg"] });
  const frontRotate = flipAnim.interpolate({ inputRange: [0, 180], outputRange: ["180deg", "360deg"] });
  const glowOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] });
  const glowScale = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.4] });

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${position}. kart, ${matched ? `eşleşti, ${symbol.label}` : revealed ? `açık, ${symbol.label}` : "kapalı"}`}
      accessibilityHint={matched ? "Bu çift bulundu." : revealed ? "Eşini bulmak için başka bir kart seç." : "Kartı çevirerek sembolü gör."}
      accessibilityState={{ disabled: !!disabled, selected: !!revealed && !matched }}
      onPress={onPress}
      disabled={disabled}
      style={{ width: cellSize, height: cellSize }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: cellSize,
            height: cellSize,
            opacity: glowOpacity,
            transform: [{ scale: glowScale }],
          },
        ]}
      />

      <Animated.View
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.cardFace,
          {
            width: cellSize,
            height: cellSize,
            transform: [{ perspective: 800 }, { rotateY: backRotate }, { scale: scaleAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={["#F4EFFA", "#E9E1F2"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.cardFaceInner, styles.cardBack]}
        >
          <View style={[styles.backMark, { width: cellSize * 0.46, height: cellSize * 0.46, borderRadius: cellSize * 0.23 }]}>
            <Text style={[styles.questionMark, { fontSize: Math.round(cellSize * 0.32) }]}>?</Text>
          </View>
          <Text maxFontSizeMultiplier={1.2} style={[styles.cardStateLabel, styles.cardBackLabel, { fontSize: Math.max(7, Math.min(10, cellSize * 0.12)) }]}>KAPALI</Text>
        </LinearGradient>
      </Animated.View>

      <Animated.View
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          styles.cardFace,
          {
            width: cellSize,
            height: cellSize,
            transform: [{ perspective: 800 }, { rotateY: frontRotate }, { scale: scaleAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={matched ? ["#EDF8F1", "#D8EDE1"] : ["#FFFFFF", "#FFF1E7"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.cardFaceInner, styles.cardFront, matched && styles.cardFaceInnerMatched]}
        >
          <View style={[
            styles.symbolFrame,
            matched && styles.symbolFrameMatched,
            { width: cellSize * 0.52, height: cellSize * 0.52, borderRadius: cellSize * 0.15 },
          ]}>
            {symbol.set === "mci" ? (
              <MaterialCommunityIcons name={symbol.icon} size={Math.round(cellSize * 0.36)} color={matched ? "#35634F" : PRIMARY} />
            ) : (
              <Ionicons name={symbol.icon} size={Math.round(cellSize * 0.36)} color={matched ? "#35634F" : PRIMARY} />
            )}
          </View>
          {matched && <View style={[styles.matchBadge, { width: Math.max(16, cellSize * 0.23), height: Math.max(16, cellSize * 0.23) }]}>
            <Ionicons name="checkmark" size={Math.max(12, Math.round(cellSize * 0.17))} color="#FFFFFF" />
          </View>}
          <Text maxFontSizeMultiplier={1.2} style={[styles.cardStateLabel, matched && styles.cardMatchedLabel, { fontSize: Math.max(7, Math.min(10, cellSize * 0.12)) }]}>{matched ? "EŞLEŞTİ" : "AÇIK"}</Text>
        </LinearGradient>
      </Animated.View>
    </TouchableOpacity>
  );
}

export default function MemoryGame({ onBack }) {
  const [deck, setDeck] = useState(() => buildDeck());
  const [activeIndices, setActiveIndices] = useState([]);
  const [inputLocked, setInputLocked] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [gameWon, setGameWon] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [movesDisplay, setMovesDisplay] = useState(0);
  const [elapsedDisplay, setElapsedDisplay] = useState(0);
  const [finalStats, setFinalStats] = useState({ moves: 0, seconds: 0 });
  const [bestMoves, setBestMoves] = useState(null);
  const [bestTime, setBestTime] = useState(null);
  const [cellSize, setCellSize] = useState(80);

  const movesRef = useRef(0);
  const elapsedRef = useRef(0);
  const timerRef = useRef(null);
  const bestScoreRef = useRef(0);
  const cardCount = SYMBOLS.length * 2;
  const flipAnims = useRef(Array.from({ length: cardCount }, () => new Animated.Value(0))).current;
  const scaleAnims = useRef(Array.from({ length: cardCount }, () => new Animated.Value(1))).current;
  const glowAnims = useRef(Array.from({ length: cardCount }, () => new Animated.Value(0))).current;
  const overlayEnter = useRef(new Animated.Value(0)).current;
  const confettiConfig = useRef(buildConfettiConfig()).current;
  const confettiAnims = useRef(
    Array.from({ length: CONFETTI_COUNT }, () => ({
      translateY: new Animated.Value(0),
      rotate: new Animated.Value(0),
      opacity: new Animated.Value(1),
    }))
  ).current;

  const matchedPairs = Math.floor(deck.filter((card) => card.matched).length / 2);

  useEffect(() => {
    let active = true;

    const loadBest = async () => {
      const [localMoves, localTime, localScore] = await Promise.all([
        AsyncStorage.getItem(BEST_MOVES_KEY),
        AsyncStorage.getItem(BEST_TIME_KEY),
        AsyncStorage.getItem(BEST_SCORE_KEY),
      ]);
      if (!active) return;
      setBestMoves(localMoves ? parseInt(localMoves, 10) : null);
      setBestTime(localTime ? parseInt(localTime, 10) : null);

      const localScoreNum = parseInt(localScore || "0", 10) || 0;
      const remoteScore = await fetchGameBestScore("memory");
      if (!active) return;

      const mergedScore = Math.max(localScoreNum, remoteScore);
      bestScoreRef.current = mergedScore;

      if (mergedScore > localScoreNum) {
        AsyncStorage.setItem(BEST_SCORE_KEY, String(mergedScore));
      }
      if (localScoreNum > remoteScore) {
        syncGameBestScore("memory", localScoreNum, { source: "mobile" });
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
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const playMatchEffects = (index) => {
    glowAnims[index].setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(glowAnims[index], { toValue: 1, duration: 150, useNativeDriver: true }),
        Animated.timing(glowAnims[index], { toValue: 0, duration: 350, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(scaleAnims[index], { toValue: 1.12, duration: 150, useNativeDriver: true }),
        Animated.timing(scaleAnims[index], { toValue: 1, duration: 150, useNativeDriver: true }),
      ]),
    ]).start();
  };

  useEffect(() => {
    if (activeIndices.length !== 2) return undefined;
    const [a, b] = activeIndices;
    setInputLocked(true);
    movesRef.current += 1;
    setMovesDisplay(movesRef.current);

    const isMatch = deck[a].symbol.icon === deck[b].symbol.icon;

    if (isMatch) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const matchedCountAfter = deck.filter((card) => card.matched).length + 2;
      const timeout = setTimeout(() => {
        setDeck((prev) =>
          prev.map((card, i) => (i === a || i === b ? { ...card, matched: true } : card))
        );
        playMatchEffects(a);
        playMatchEffects(b);
        setActiveIndices([]);
        setInputLocked(false);
        if (matchedCountAfter === deck.length) {
          finishGame(movesRef.current, elapsedRef.current);
        }
      }, 260);
      return () => clearTimeout(timeout);
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const timeout = setTimeout(() => {
      Animated.timing(flipAnims[a], { toValue: 0, duration: 260, useNativeDriver: true }).start();
      Animated.timing(flipAnims[b], { toValue: 0, duration: 260, useNativeDriver: true }).start();
      setActiveIndices([]);
      setInputLocked(false);
    }, 960);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndices]);

  useEffect(() => {
    if (!gameWon) return;

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

    overlayEnter.setValue(0);
    Animated.timing(overlayEnter, { toValue: 1, duration: 220, useNativeDriver: true }).start();

    confettiAnims.forEach((anim, i) => {
      anim.translateY.setValue(0);
      anim.rotate.setValue(0);
      anim.opacity.setValue(1);
      const cfg = confettiConfig[i];
      Animated.parallel([
        Animated.timing(anim.translateY, {
          toValue: 320,
          duration: cfg.duration,
          delay: cfg.delay,
          useNativeDriver: true,
        }),
        Animated.timing(anim.rotate, {
          toValue: 1,
          duration: cfg.duration,
          delay: cfg.delay,
          useNativeDriver: true,
        }),
        Animated.timing(anim.opacity, {
          toValue: 0,
          duration: cfg.duration * 0.4,
          delay: cfg.delay + cfg.duration * 0.6,
          useNativeDriver: true,
        }),
      ]).start();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameWon]);

  const finishGame = (finalMoves, finalSeconds) => {
    setFinalStats({ moves: finalMoves, seconds: finalSeconds });

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const newRecord = bestMoves == null || finalMoves < bestMoves;
    setIsNewRecord(newRecord);
    if (newRecord) {
      setBestMoves(finalMoves);
      AsyncStorage.setItem(BEST_MOVES_KEY, String(finalMoves));
    }
    if (bestTime == null || finalSeconds < bestTime) {
      setBestTime(finalSeconds);
      AsyncStorage.setItem(BEST_TIME_KEY, String(finalSeconds));
    }

    const score = Math.max(0, 1000 - finalMoves * 20 - finalSeconds * 3);
    if (score > bestScoreRef.current) {
      bestScoreRef.current = score;
      AsyncStorage.setItem(BEST_SCORE_KEY, String(score));
      syncGameBestScore("memory", score, { source: "mobile", moves: finalMoves, seconds: finalSeconds });
    }

    setGameWon(true);
  };

  const startTimer = () => {
    timerRef.current = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedDisplay(elapsedRef.current);
    }, 1000);
  };

  const flipCard = (index) => {
    if (inputLocked || gameWon) return;
    if (deck[index].matched) return;
    if (activeIndices.includes(index) || activeIndices.length >= 2) return;

    if (!hasStarted) {
      setHasStarted(true);
      startTimer();
    }

    Haptics.selectionAsync().catch(() => {});
    Animated.timing(flipAnims[index], { toValue: 180, duration: 260, useNativeDriver: true }).start();
    setActiveIndices((prev) => [...prev, index]);
  };

  const resetGame = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    flipAnims.forEach((value) => value.setValue(0));
    scaleAnims.forEach((value) => value.setValue(1));
    glowAnims.forEach((value) => value.setValue(0));
    overlayEnter.setValue(0);
    confettiAnims.forEach((anim) => {
      anim.translateY.setValue(0);
      anim.rotate.setValue(0);
      anim.opacity.setValue(1);
    });
    movesRef.current = 0;
    elapsedRef.current = 0;
    setMovesDisplay(0);
    setElapsedDisplay(0);
    setFinalStats({ moves: 0, seconds: 0 });
    setActiveIndices([]);
    setInputLocked(false);
    setHasStarted(false);
    setGameWon(false);
    setIsNewRecord(false);
    setDeck(buildDeck());
  };

  const onBoardLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    const usable = width - BOARD_PADDING * 2 - GAP * (COLS - 1);
    const availableHeight = event.nativeEvent.layout.height - BOARD_PADDING * 2 - GAP * (COLS - 1);
    const size = Math.min(Math.floor(usable / COLS), Math.floor(availableHeight / COLS), MAX_CELL);
    if (size > 0) setCellSize(size);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
      <View style={styles.screen}>
        <View >
          <AppHeader title="Hafıza Oyunu" subtitle="İki kart aç, aynı sembolleri bul" showBack onBackPress={onBack} />
        </View>

        <View style={styles.content}>
          <View style={styles.scoreRow}>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreLbl}>HAMLE</Text>
                <Text style={styles.scoreText}>{movesDisplay}</Text>
              </View>
              <View style={styles.scoreBadgeMuted}>
                <Text style={styles.scoreLblMuted}>EN İYİ</Text>
                <Text style={styles.scoreTextMuted}>{bestMoves ?? "–"}</Text>
              </View>
            </View>
          <View style={styles.infoStrip}>
            <View style={styles.infoPill}>
              <MaterialIcons
                name={hasStarted ? "schedule" : "touch-app"}
                size={15}
                color={PRIMARY}
              />
              <Text style={styles.infoText}>
                {hasStarted ? `Süre ${formatTime(elapsedDisplay)}` : "Bir kart seç, sonra eşini bul"}
              </Text>
            </View>

            <View style={styles.progressRow}>
              {SYMBOLS.map((_, i) => (
                <View
                  key={i}
                  style={[styles.progressDot, i < matchedPairs && styles.progressDotActive]}
                />
              ))}
            </View>
          </View>

          <View style={styles.gameCard}>
            <View style={styles.boardWrap} onLayout={onBoardLayout}>
              <View style={[styles.board, { width: cellSize * COLS + GAP * (COLS - 1) }]}>
                {deck.map((card, index) => (
                  <MemoryCard
                    key={index}
                    symbol={card.symbol}
                    matched={card.matched}
                    revealed={card.matched || activeIndices.includes(index)}
                    position={index + 1}
                    cellSize={cellSize}
                    flipAnim={flipAnims[index]}
                    scaleAnim={scaleAnims[index]}
                    glowAnim={glowAnims[index]}
                    disabled={card.matched || activeIndices.includes(index) || inputLocked}
                    onPress={() => flipCard(index)}
                  />
                ))}
              </View>

              {gameWon ? (
                <View style={styles.overlay}>
                  {confettiConfig.map((piece, i) => (
                    <Animated.View
                      key={i}
                      pointerEvents="none"
                      style={[
                        styles.confettiPiece,
                        {
                          left: `${piece.left}%`,
                          width: piece.size,
                          height: piece.size * 1.6,
                          backgroundColor: piece.color,
                          opacity: confettiAnims[i].opacity,
                          transform: [
                            { translateY: confettiAnims[i].translateY },
                            {
                              rotate: confettiAnims[i].rotate.interpolate({
                                inputRange: [0, 1],
                                outputRange: ["0deg", `${piece.rotateDeg}deg`],
                              }),
                            },
                          ],
                        },
                      ]}
                    />
                  ))}

                  <Animated.View
                    style={[
                      styles.overlayCard,
                      {
                        opacity: overlayEnter,
                        transform: [
                          {
                            scale: overlayEnter.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.9, 1],
                            }),
                          },
                        ],
                      },
                    ]}
                  >
                    <Text style={styles.overlayTitle}>Harika, Tamamladın!</Text>
                    {isNewRecord ? <Text style={styles.overlayScore}>Yeni Rekor!</Text> : null}
                    <Text style={styles.overlayHint}>
                      Hamle: {finalStats.moves} · Süre: {formatTime(finalStats.seconds)}
                    </Text>
                    <TouchableOpacity style={styles.btn} onPress={resetGame}>
                      <Text style={styles.btnText}>Tekrar Oyna</Text>
                    </TouchableOpacity>
                  </Animated.View>
                </View>
              ) : null}
            </View>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Yeni hafıza oyunu" onPress={resetGame} style={styles.restart}><Text style={styles.restartText}>Yeni oyun</Text></TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  restart: { minHeight: 44, borderRadius: 12, backgroundColor: "#F7E7E0", alignItems: "center", justifyContent: "center" },
  restartText: { color: PRIMARY, fontSize: 13, fontWeight: "600" },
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
  titleWrap: { flex: 1, paddingHorizontal: 12 },
  topTitle: { color: "#111827", fontSize: 17, fontWeight: "800" },
  topSubtitle: { color: "#8A94A6", fontSize: 12, marginTop: 2, fontWeight: "600" },
  scoreRow: {
    justifyContent: "flex-end", flexDirection: "row", gap: 8 },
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
  content: { flex: 1, padding: 16, paddingTop: 14, gap: 12 },
  infoStrip: {
    flexWrap: "wrap", gap: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  infoPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F7E7E0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#F5DDCF",
  },
  infoText: { fontSize: 12, fontWeight: "700", color: "#A95B35" },
  progressRow: { flexDirection: "row", gap: 6 },
  progressDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ECEFF3" },
  progressDotActive: { backgroundColor: PRIMARY },
  gameCard: {
    flex: 1,
    backgroundColor: "#F8F8F8",
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  boardWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: BOARD_PADDING,
  },
  board: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: GAP,
  },
  glow: {
    position: "absolute",
    top: 0,
    left: 0,
    borderRadius: 999,
    backgroundColor: PRIMARY,
  },
  cardFace: {
    position: "absolute",
    top: 0,
    left: 0,
    borderRadius: 14,
    backfaceVisibility: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  cardFaceInner: {
    flex: 1,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#F5DDCF",
  },
  cardBack: { borderWidth: 1.5, borderStyle: "dashed", borderColor: "#9D91B0" },
  backMark: { alignItems: "center", justifyContent: "center", backgroundColor: "#F9F5FD", borderWidth: 1, borderColor: "#C8BBD9", marginBottom: 8 },
  questionMark: { fontWeight: "800", color: "#685A87" },
  cardFront: { borderWidth: 1.5, borderColor: "#D6A48C" },
  symbolFrame: { alignItems: "center", justifyContent: "center", backgroundColor: "#FFF8F2", borderWidth: 1, borderColor: "#E5C1AC", marginBottom: 8 },
  symbolFrameMatched: { backgroundColor: "#F4FBF6", borderColor: "#91B7A2" },
  cardFaceInnerMatched: { borderWidth: 2, borderColor: "#4E816B" },
  cardStateLabel: { position: "absolute", bottom: 5, color: "#854A35", fontWeight: "800", letterSpacing: 0.4 },
  cardBackLabel: { color: "#685A87" },
  cardMatchedLabel: { color: "#35634F" },
  matchBadge: { position: "absolute", top: 4, right: 4, borderRadius: 999, backgroundColor: "#4E816B", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FFFFFF" },
  confettiPiece: {
    position: "absolute",
    top: -20,
    borderRadius: 2,
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.72)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    overflow: "hidden",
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
  overlayTitle: { fontSize: 26, fontWeight: "800", color: "white", textAlign: "center" },
  overlayScore: { fontSize: 19, fontWeight: "700", color: "#FDBA74", marginTop: 8 },
  overlayHint: { fontSize: 14, color: "rgba(255,255,255,0.72)", marginTop: 10, textAlign: "center" },
  btn: {
    backgroundColor: PRIMARY,
    paddingHorizontal: 28,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 16,
  },
  btnText: { color: "white", fontWeight: "700", fontSize: 16 },
});
