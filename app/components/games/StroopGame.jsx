import AppHeader from "../AppHeader";
import GameHowTo, { HowToButton, useGameHowTo } from "./GameHowTo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Animated, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchGameBestScore, syncGameBestScore } from "../../src/services/gameScores";

const PRIMARY = "#A34A38";
const CONFETTI_COLORS = [PRIMARY, "#FDBA74", "#FFFFFF", "#F08A57"];
const CONFETTI_COUNT = 24;

const COLORS = [
  { key: "red", label: "KIRMIZI", hex: "#E5484D" },
  { key: "blue", label: "MAVİ", hex: "#3B82F6" },
  { key: "green", label: "YEŞİL", hex: "#16A34A" },
  { key: "yellow", label: "SARI", hex: "#F5B400" },
  { key: "purple", label: "MOR", hex: "#8B5CF6" },
  { key: "orange", label: "TURUNCU", hex: "#F97316" },
];

const ROUND_SECONDS = 60;
const PENALTY_SECONDS = 3;
const POINTS_BASE = 10;
const STREAK_TIER1 = 5;
const STREAK_TIER2 = 10;
const SWATCH_GAP = 14;
const MAX_SWATCH = 80;
const SWATCH_PADDING = 12;

const BEST_SCORE_KEY = "@duyona_stroop_best_score";

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

const generateRound = (prev) => {
  let word;
  let ink;
  let attempts = 0;
  do {
    word = pickRandom(COLORS);
    if (Math.random() < 0.8) {
      const others = COLORS.filter((c) => c.key !== word.key);
      ink = pickRandom(others);
    } else {
      ink = word;
    }
    attempts += 1;
  } while (prev && word.key === prev.word.key && ink.key === prev.ink.key && attempts < 10);
  return { word, ink };
};

const multiplierFor = (streak) => (streak >= STREAK_TIER2 ? 3 : streak >= STREAK_TIER1 ? 2 : 1);
const multiplierLabel = (streak) => (streak >= STREAK_TIER2 ? " ×3" : streak >= STREAK_TIER1 ? " ×2" : "");

const buildConfettiConfig = () =>
  Array.from({ length: CONFETTI_COUNT }, () => ({
    left: Math.random() * 92,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    delay: Math.random() * 250,
    duration: 900 + Math.random() * 500,
    size: 6 + Math.random() * 6,
    rotateDeg: 360 + Math.random() * 360,
  }));

export default function StroopGame({ onBack }) {
  const howTo = useGameHowTo("stroop");
  const [phase, setPhase] = useState("idle"); // idle | playing | finished
  const [round, setRound] = useState(() => generateRound(null));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeftDisplay, setTimeLeftDisplay] = useState(ROUND_SECONDS);
  const [finalScore, setFinalScore] = useState(0);
  const [bestScore, setBestScore] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [flash, setFlash] = useState(null); // { index, correct }
  const [swatchSize, setSwatchSize] = useState(72);

  const roundRef = useRef(round);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const bestScoreRef = useRef(0);
  const correctRef = useRef(0);
  const wrongRef = useRef(0);
  const timerRef = useRef(null);
  const flashTimeoutRef = useRef(null);

  const wordScale = useRef(new Animated.Value(1)).current;
  const scaleAnims = useRef(COLORS.map(() => new Animated.Value(1))).current;
  const overlayEnter = useRef(new Animated.Value(0)).current;
  const confettiConfig = useRef(buildConfettiConfig()).current;
  const confettiAnims = useRef(
    Array.from({ length: CONFETTI_COUNT }, () => ({
      translateY: new Animated.Value(0),
      rotate: new Animated.Value(0),
      opacity: new Animated.Value(1),
    }))
  ).current;

  useEffect(() => {
    let active = true;

    const loadBest = async () => {
      const localScore = await AsyncStorage.getItem(BEST_SCORE_KEY);
      const localScoreNum = parseInt(localScore || "0", 10) || 0;
      const remoteScore = await fetchGameBestScore("stroop");
      if (!active) return;

      const mergedScore = Math.max(localScoreNum, remoteScore);
      bestScoreRef.current = mergedScore;
      setBestScore(mergedScore);

      if (mergedScore > localScoreNum) {
        AsyncStorage.setItem(BEST_SCORE_KEY, String(mergedScore));
      }
      if (localScoreNum > remoteScore) {
        syncGameBestScore("stroop", localScoreNum, { source: "mobile" });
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
      if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    wordScale.setValue(0.85);
    Animated.spring(wordScale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  // "Nasıl oynanır" penceresi açıkken süre durur.
  const pausedRef = useRef(false);
  useEffect(() => {
    pausedRef.current = howTo.visible;
  }, [howTo.visible]);

  const startTimer = () => {
    timerRef.current = setInterval(() => {
      if (pausedRef.current) return;
      timeLeftRef.current -= 1;
      setTimeLeftDisplay(Math.max(0, timeLeftRef.current));
      if (timeLeftRef.current <= 0) {
        clearInterval(timerRef.current);
        timerRef.current = null;
        finishGame();
      }
    }, 1000);
  };

  const beginRun = () => {
    scoreRef.current = 0;
    streakRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    correctRef.current = 0;
    wrongRef.current = 0;
    setScore(0);
    setStreak(0);
    setTimeLeftDisplay(ROUND_SECONDS);
    setIsNewRecord(false);
    overlayEnter.setValue(0);
    scaleAnims.forEach((v) => v.setValue(1));
    const first = generateRound(null);
    roundRef.current = first;
    setRound(first);
    setPhase("playing");
    Haptics.selectionAsync().catch(() => {});
    startTimer();
  };

  const finishGame = () => {
    const total = scoreRef.current;
    setFinalScore(total);
    setPhase("finished");

    const newRecord = total > bestScoreRef.current;
    setIsNewRecord(newRecord);
    if (newRecord) {
      bestScoreRef.current = total;
      setBestScore(total);
      AsyncStorage.setItem(BEST_SCORE_KEY, String(total));
      syncGameBestScore("stroop", total, {
        source: "mobile",
        correct: correctRef.current,
        wrong: wrongRef.current,
      });
    }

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
  };

  const applyPenalty = () => {
    timeLeftRef.current = Math.max(0, timeLeftRef.current - PENALTY_SECONDS);
    setTimeLeftDisplay(timeLeftRef.current);
    if (timeLeftRef.current <= 0 && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
      finishGame();
    }
  };

  const playFlash = (index, correct) => {
    if (flashTimeoutRef.current) clearTimeout(flashTimeoutRef.current);
    setFlash({ index, correct });
    flashTimeoutRef.current = setTimeout(() => setFlash(null), 260);

    Animated.sequence([
      Animated.timing(scaleAnims[index], {
        toValue: correct ? 1.16 : 0.88,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnims[index], { toValue: 1, duration: 150, useNativeDriver: true }),
    ]).start();
  };

  const handleAnswer = (colorKey, index) => {
    if (phase !== "playing") return;

    const isCorrect = colorKey === roundRef.current.ink.key;

    if (isCorrect) {
      const newStreak = streakRef.current + 1;
      streakRef.current = newStreak;
      setStreak(newStreak);
      scoreRef.current += POINTS_BASE * multiplierFor(newStreak);
      setScore(scoreRef.current);
      correctRef.current += 1;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      streakRef.current = 0;
      setStreak(0);
      wrongRef.current += 1;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      applyPenalty();
    }

    playFlash(index, isCorrect);

    if (timeLeftRef.current > 0) {
      const next = generateRound(roundRef.current);
      roundRef.current = next;
      setRound(next);
    }
  };

  const onGridLayout = (event) => {
    const width = event.nativeEvent.layout.width;
    const usable = width - SWATCH_PADDING * 2 - SWATCH_GAP * 2;
    const size = Math.min(Math.floor(usable / 3), MAX_SWATCH);
    if (size > 0) setSwatchSize(size);
  };

  const urgent = phase === "playing" && timeLeftDisplay <= 10;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom", "left", "right"]}>
      <View style={styles.screen}>
        <View >
          <AppHeader title="Stroop" subtitle="Yazının rengini seç" showBack onBackPress={onBack} rightContent={<HowToButton onPress={howTo.open} />} />
          <GameHowTo gameKey="stroop" visible={howTo.visible} onClose={howTo.close} />
        </View>

        <View style={styles.content}>
          <View style={styles.statsRow}>
            <View style={[styles.statTile, urgent && styles.statTileUrgent]}>
              <View style={styles.statHead}>
                <MaterialIcons name="timer" size={13} color={urgent ? "#DC2626" : PRIMARY} />
                <Text style={[styles.statLabel, urgent && styles.statLabelUrgent]}>SÜRE</Text>
              </View>
              <Text style={[styles.statValue, urgent && styles.statValueUrgent]}>{phase === "idle" ? ROUND_SECONDS : timeLeftDisplay}<Text style={styles.statUnit}> sn</Text></Text>
            </View>
            <View style={[styles.statTile, styles.statTileScore]}>
              <View style={styles.statHead}>
                <MaterialIcons name="star" size={13} color="#FFE2D4" />
                <Text style={[styles.statLabel, styles.statLabelLight]}>SKOR</Text>
              </View>
              <Text style={[styles.statValue, styles.statValueLight]}>{score}</Text>
            </View>
            <View style={[styles.statTile, streak >= STREAK_TIER1 && styles.statTileHot]}>
              <View style={styles.statHead}>
                <MaterialIcons name="local-fire-department" size={13} color={PRIMARY} />
                <Text style={styles.statLabel}>SERİ</Text>
              </View>
              <Text style={styles.statValue}>{streak}{multiplierLabel(streak) ? <Text style={styles.statMult}>{multiplierLabel(streak)}</Text> : null}</Text>
            </View>
            <View style={styles.statTile}>
              <View style={styles.statHead}>
                <MaterialIcons name="emoji-events" size={13} color={PRIMARY} />
                <Text style={styles.statLabel}>EN İYİ</Text>
              </View>
              <Text style={styles.statValue}>{bestScore}</Text>
            </View>
          </View>
          <View style={styles.gameCard}>
            <View style={styles.wordWrap}>
              <Animated.Text
                style={[styles.wordText, { color: round.ink.hex, transform: [{ scale: wordScale }] }]}
              >
                {round.word.label}
              </Animated.Text>
            </View>

            <View style={styles.swatchGrid} onLayout={onGridLayout}>
              {COLORS.map((color, index) => (
                <Animated.View
                  key={color.key}
                  style={{ transform: [{ scale: scaleAnims[index] }] }}
                >
                  <TouchableOpacity
                    activeOpacity={0.85}
                    accessibilityRole="button" accessibilityLabel={`${color.label} rengini seç`}
                    disabled={phase !== "playing"}
                    onPress={() => handleAnswer(color.key, index)}
                    style={[
                      styles.swatch,
                      {
                        width: swatchSize,
                        height: Math.max(48, Math.min(76, swatchSize)),
                        borderRadius: 16,
                        backgroundColor: color.hex,
                      },
                      flash?.index === index && (flash.correct ? styles.swatchCorrect : styles.swatchWrong),
                    ]}
                  ><Text style={{ color: ["yellow", "orange", "green"].includes(color.key) ? "#15202B" : "#FFFFFF", fontSize: 14, fontWeight: "700" }}>{color.label}</Text></TouchableOpacity>
                </Animated.View>
              ))}
            </View>

            {phase === "idle" ? (
              <View style={[styles.overlay, styles.overlayIdle]}>
                <View style={styles.introWrap}>
                  <View style={styles.introTop}>
                    <Text style={styles.introKicker}>RENK • DİKKAT • HIZ</Text>
                    <Text style={styles.introTitle}>Yazıya değil,{"\n"}renge bak</Text>
                  </View>

                  <View style={styles.demo}>
                    <View style={styles.demoWord}>
                      <Text style={styles.demoWordText}>MAVİ</Text>
                    </View>
                    <MaterialIcons name="arrow-downward" size={26} color="#9CA3AF" />
                    <View style={styles.demoSwatch}>
                      <Text style={styles.demoSwatchText}>KIRMIZI</Text>
                      <MaterialIcons name="check-circle" size={22} color="#FFFFFF" />
                    </View>
                    <Text style={styles.demoCaption}>Yazı “MAVİ” diyor ama kırmızı yazılmış. Kırmızı'ya dokun.</Text>
                  </View>

                  <View style={styles.ruleRow}>
                    <View style={styles.ruleBox}>
                      <MaterialIcons name="timer" size={20} color={PRIMARY} />
                      <Text style={styles.ruleValue}>60 sn</Text>
                      <Text style={styles.ruleLabel}>süren</Text>
                    </View>
                    <View style={styles.ruleBox}>
                      <MaterialIcons name="local-fire-department" size={20} color={PRIMARY} />
                      <Text style={styles.ruleValue}>×2 ×3</Text>
                      <Text style={styles.ruleLabel}>seri çarpanı</Text>
                    </View>
                    <View style={styles.ruleBox}>
                      <MaterialIcons name="remove-circle-outline" size={20} color="#DC2626" />
                      <Text style={styles.ruleValue}>-3 sn</Text>
                      <Text style={styles.ruleLabel}>yanlış cevap</Text>
                    </View>
                  </View>

                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Stroop başla" style={styles.introButton} onPress={beginRun} activeOpacity={0.85}>
                    <MaterialIcons name="play-arrow" size={24} color="#FFFFFF" />
                    <Text style={styles.introButtonText}>Başla</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {phase === "finished" ? (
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
                          scale: overlayEnter.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
                        },
                      ],
                    },
                  ]}
                >
                  <Text style={styles.overlayTitle}>Süre Bitti!</Text>
                  {isNewRecord ? <Text style={styles.overlayScore}>Yeni Rekor!</Text> : null}
                  <Text style={styles.overlayHint}>Skor: {finalScore}</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Stroop başla" style={styles.btn} onPress={beginRun}>
                    <Text style={styles.btnText}>Tekrar Oyna</Text>
                  </TouchableOpacity>
                </Animated.View>
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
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
  statsRow: { flexDirection: "row", gap: 8 },
  statTile: { flex: 1, minWidth: 0, backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#ECEFF3", paddingVertical: 9, paddingHorizontal: 10, gap: 2 },
  statTileScore: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  statTileUrgent: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  statTileHot: { backgroundColor: "#FFF4ED", borderColor: "#F5C7B0" },
  statHead: { flexDirection: "row", alignItems: "center", gap: 4 },
  statLabel: { fontSize: 10, fontWeight: "800", letterSpacing: 0.6, color: "#8A94A6" },
  statLabelLight: { color: "rgba(255,255,255,0.8)" },
  statLabelUrgent: { color: "#DC2626" },
  statValue: { fontSize: 22, lineHeight: 28, fontWeight: "800", color: "#111827" },
  statValueLight: { color: "#FFFFFF" },
  statValueUrgent: { color: "#DC2626" },
  statUnit: { fontSize: 12, fontWeight: "700" },
  statMult: { fontSize: 13, fontWeight: "800", color: PRIMARY },  scoreRow: {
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
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  infoPillUrgent: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  infoText: { fontSize: 12, fontWeight: "700", color: "#A95B35" },
  infoTextUrgent: { color: "#DC2626" },
  comboPill: {
    backgroundColor: "#F6F7F9",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#ECEFF3",
  },
  comboText: { fontSize: 12, fontWeight: "700", color: "#111827" },
  gameCard: {
    flex: 1,
    backgroundColor: "#F8F8F8",
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "space-evenly",
    paddingVertical: 24,
  },
  wordWrap: {
    backgroundColor: "#111827", borderRadius: 18, paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  wordText: {
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: 1,
    textAlign: "center",
  },
  swatchGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: SWATCH_GAP,
    paddingHorizontal: SWATCH_PADDING,
    width: "100%",
  },
  swatch: {
    alignItems: "center", justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
    borderWidth: 3,
    borderColor: "transparent",
  },
  swatchCorrect: { borderColor: "#22C55E" },
  swatchWrong: { borderColor: "#DC2626" },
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
  overlayIdle: { backgroundColor: "#F8F8F8", paddingHorizontal: 0 },
  introWrap: { flex: 1, width: "100%", paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16, justifyContent: "space-between" },
  introTop: { alignItems: "center" },
  introKicker: { fontSize: 11, fontWeight: "800", letterSpacing: 1.5, color: PRIMARY },
  introTitle: { fontSize: 26, lineHeight: 32, fontWeight: "800", color: "#111827", textAlign: "center", marginTop: 8 },
  demo: { alignItems: "center", gap: 6 },
  demoWord: { backgroundColor: "#111827", borderRadius: 16, paddingVertical: 12, paddingHorizontal: 30 },
  demoWordText: { fontSize: 34, fontWeight: "800", letterSpacing: 1, color: "#E5484D" },
  demoSwatch: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#E5484D", borderRadius: 16, paddingVertical: 11, paddingHorizontal: 26, elevation: 4, shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 5, shadowOffset: { width: 0, height: 3 } },
  demoSwatchText: { color: "#FFFFFF", fontWeight: "800", fontSize: 16 },
  demoCaption: { fontSize: 14, lineHeight: 20, color: "#4B5563", textAlign: "center", marginTop: 8, paddingHorizontal: 8 },
  ruleRow: { flexDirection: "row", gap: 10 },
  ruleBox: { flex: 1, alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#EDE3DE", paddingVertical: 10, gap: 1 },
  ruleValue: { fontSize: 16, fontWeight: "800", color: "#1F2937" },
  ruleLabel: { fontSize: 11, color: "#6B7280", fontWeight: "600" },
  introButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: PRIMARY, borderRadius: 18, paddingVertical: 15 },
  introButtonText: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },  overlayTitle: { fontSize: 26, fontWeight: "800", color: "white", textAlign: "center" },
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
