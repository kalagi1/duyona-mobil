import { formFieldStyle } from "../src/theme/formInput";
import AppHeader from "../components/AppHeader";
import HealthConsentGate from "../components/HealthConsentGate";
import { COLORS } from "../src/theme/colors";
import { FEED } from "../src/theme/feed";
import { EMPTY_LAYOUT, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  RadialGradient,
  Stop,
} from "react-native-svg";
import apiClient from "../src/lib/apiClient";

const PRIMARY = COLORS.primary;
const BG = COLORS.background;

const MOODS = [
  { key: "great", label: "Harika", desc: "Enerjik, keyifli ve parlak", color: "#F472B6" },
  { key: "good", label: "İyi", desc: "Dengede ve huzurlu", color: "#60A5FA" },
  { key: "calm", label: "Sakin", desc: "Yumuşak ve dingin", color: "#22C55E" },
  { key: "tired", label: "Yorgun", desc: "Dinlenmeye ihtiyaç var", color: "#FACC15" },
  { key: "anxious", label: "Kaygılı", desc: "Zihin yoğun ve gergin", color: "#FB923C" },
  { key: "low", label: "Üzgün", desc: "İçine kapanık ve ağır", color: "#C084FC" },
];

const MOOD_MAP = MOODS.reduce((acc, item, index) => {
  acc[item.key] = { ...item, index };
  return acc;
}, {});

const DAY_LABELS = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(base, amount) {
  const next = new Date(base);
  next.setDate(next.getDate() + amount);
  return next;
}

function calcStreak(entries) {
  if (!entries.length) return 0;
  const dates = new Set(entries.map((entry) => entry.date));
  const now = new Date();
  const today = todayStr();

  if (!dates.has(today)) {
    const yesterday = dateStr(addDays(now, -1));
    if (!dates.has(yesterday)) return 0;
    let streak = 0;
    let cursor = addDays(now, -1);
    while (dates.has(dateStr(cursor))) {
      streak += 1;
      cursor = addDays(cursor, -1);
    }
    return streak;
  }

  let streak = 0;
  let cursor = now;
  while (dates.has(dateStr(cursor))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function normalizeEntries(rawItems) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  return items
    .map((item) => {
      const moodKey = String(item?.mood_key || "");
      const moodMeta = MOOD_MAP[moodKey];
      if (!moodMeta) return null;
      const createdAt = item?.created_at ? new Date(item.created_at) : new Date();
      return {
        id: item?.id,
        date: String(item?.recorded_on || todayStr()),
        moodKey,
        moodIndex: moodMeta.index,
        note: String(item?.note || ""),
        ts: Number.isNaN(createdAt.getTime()) ? Date.now() : createdAt.getTime(),
      };
    })
    .filter(Boolean);
}

function MoodDot({ color, size = 18, style }) {
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          shadowColor: color,
          shadowOpacity: 0.36,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 2 },
          elevation: 2,
        },
        style,
      ]}
    />
  );
}

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

function StreakCard({ streak, caption }) {
  const nextMilestone = STREAK_MILESTONES.find((item) => item > streak) || null;
  const previousMilestone =
    [...STREAK_MILESTONES].reverse().find((item) => item <= streak) || 0;
  const progress = nextMilestone
    ? (streak - previousMilestone) / (nextMilestone - previousMilestone)
    : 1;

  const progressAnim = useRef(new Animated.Value(0)).current;
  const flameAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    progressAnim.setValue(0);
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, progressAnim]);

  useEffect(() => {
    // "Hareketi azalt" açıksa alev animasyonu çalışmaz.
    let cancelled = false;
    let loop = null;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduce) => {
        if (cancelled || reduce) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(flameAnim, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
            Animated.timing(flameAnim, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
          ]),
        );
        loop.start();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (loop) loop.stop();
    };
  }, [flameAnim]);

  const active = streak > 0;
  const flameScale = flameAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const flameOpacity = flameAnim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });

  return (
    <View style={styles.streakCard}>
      <LinearGradient
        colors={active ? ["#A34A38", "#874A3B", "#745146"] : ["#9B8C82", "#B7A99C"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.streakGradient}
      >
        <View style={styles.streakTopRow}>
        <Animated.Text
          style={[
            styles.streakFlame,
            { transform: [{ scale: flameScale }], opacity: flameOpacity },
          ]}
        >
          🔥
        </Animated.Text>
        <View style={styles.streakNumberRow}>
          <Text style={styles.streakBigValue}>{streak}</Text>
          <Text style={styles.streakDayText}>gün</Text>
        </View>
        <Text style={styles.streakSubText}>
          {active ? "üst üste\nruh hali kaydı" : "bir kayıtla\nbaşlayabilirsin"}
        </Text>
        </View>

        {active && nextMilestone ? (
          <View style={styles.streakProgressWrap}>
            <View style={styles.streakProgressTrack}>
              <Animated.View
                style={[
                  styles.streakProgressBar,
                  {
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0%", "100%"],
                    }),
                  },
                ]}
              />
            </View>
            <Text style={styles.streakProgressText}>
              {nextMilestone} güne {nextMilestone - streak} kaldı
            </Text>
          </View>
        ) : null}
      </LinearGradient>

      <View style={styles.streakFooter}>
        <View style={styles.milestoneRow}>
          {STREAK_MILESTONES.map((item) => {
            const achieved = streak >= item;
            return (
              <View key={item} style={styles.milestoneChip}>
                <View
                  style={[
                    styles.milestoneChipDot,
                    achieved ? styles.milestoneChipDotActive : null,
                  ]}
                >
                  {achieved ? <Text style={styles.milestoneChipCheck}>✓</Text> : null}
                </View>
                <Text
                  style={[
                    styles.milestoneChipLabel,
                    achieved ? styles.milestoneChipLabelActive : null,
                  ]}
                >
                  {item}
                </Text>
              </View>
            );
          })}
        </View>
        <Text style={styles.streakCaption}>{caption}</Text>
      </View>
    </View>
  );
}

function WeeklyStrip({ entries, onSelect }) {
  const today = new Date();
  const dayIndex = today.getDay();
  const monday = addDays(today, -(dayIndex === 0 ? 6 : dayIndex - 1));
  const entryMap = new Map(entries.map((entry) => [entry.date, entry]));

  return (
    <View style={styles.weekRow}>
      {Array.from({ length: 7 }, (_, index) => {
        const date = addDays(monday, index);
        const key = dateStr(date);
        const entry = entryMap.get(key);
        const moodMeta = entry ? MOOD_MAP[entry.moodKey] : null;
        const isToday = key === todayStr();
        const isFuture = date > today;
        const Day = entry ? TouchableOpacity : View;
        const dayProps = entry
          ? {
              activeOpacity: 0.7,
              onPress: () => onSelect && onSelect(entry),
              accessibilityRole: "button",
              accessibilityLabel: `${date.getDate()} ${MONTH_NAMES[date.getMonth()]}, ${moodMeta.label}. Kaydı aç.`,
            }
          : {};

        return (
          <Day key={key} {...dayProps} style={[styles.weekDayCol, isToday && styles.weekDayToday]}>
            <TurkishUppercaseText style={[styles.weekDayLabel, isToday && styles.weekDayLabelToday]}>{DAY_LABELS[index]}</TurkishUppercaseText>
            <Text style={[styles.weekDayNumber, isToday && styles.weekDayNumberToday]}>{date.getDate()}</Text>
            <View
              style={[
                styles.weekDayCircle,
                moodMeta ? { backgroundColor: `${moodMeta.color}22`, borderColor: moodMeta.color } : null,
                isToday && !moodMeta ? styles.weekDayCircleToday : null,
                isFuture ? styles.weekDayFuture : null,
              ]}
            >
              {moodMeta ? (
                <MoodDot color={moodMeta.color} size={20} />
              ) : (
                <View style={[styles.weekDayPlaceholder, isToday && styles.weekDayPlaceholderToday]} />
              )}
            </View>
          </Day>
        );
      })}
    </View>
  );
}

const SPHERE_SIZE = 210;
const SPHERE_C = SPHERE_SIZE / 2;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

const hexToHsl = (hex) => {
  const m = String(hex || "").replace("#", "");
  const full = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return { h: 0, s: 0, l: 0.5 };
  const r = ((num >> 16) & 255) / 255;
  const g = ((num >> 8) & 255) / 255;
  const b = (num & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let sat = 0;
  if (d !== 0) {
    sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s: sat, l };
};

const hslToHex = ({ h, s: sat, l }) => {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let rgb = [0, 0, 0];
  if (hue < 60) rgb = [c, x, 0];
  else if (hue < 120) rgb = [x, c, 0];
  else if (hue < 180) rgb = [0, c, x];
  else if (hue < 240) rgb = [0, x, c];
  else if (hue < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
};

// Tek renk bile akiskan gorunsun diye ayni rengin acik/koyu ve komsu tonlari.
const expandTones = (color) => {
  const { h, s: sat, l } = hexToHsl(color);
  return [
    color,
    hslToHex({ h: h + 14, s: clamp01(sat), l: clamp01(l + 0.16) }),
    hslToHex({ h: h - 16, s: clamp01(sat * 0.95), l: clamp01(l - 0.14) }),
    hslToHex({ h: h + 30, s: clamp01(sat * 0.9), l: clamp01(l + 0.06) }),
  ];
};

// Her leke kendi basina, kendi hizinda ve kendi yolunda akar (x, y, olcek ve
// opaklik farkli periyotlarla doner). Periyotlar birbirine oranli olmadigi icin
// hareket tekrar ediyor gibi degil, suyun icindeki murekkep gibi organik gorunur.
function FluidBlob({ blob, idKey }) {
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  const sc = useRef(new Animated.Value(0)).current;
  const op = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loopValue = (value, duration, delay, easing) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, { toValue: 1, duration, delay, easing, useNativeDriver: true }),
          Animated.timing(value, { toValue: 0, duration, easing, useNativeDriver: true }),
        ]),
      );
    const loops = [
      loopValue(x, blob.durX, blob.delay, Easing.inOut(Easing.sin)),
      loopValue(y, blob.durY, blob.delay * 0.6, Easing.inOut(Easing.sin)),
      loopValue(sc, blob.durS, 0, Easing.inOut(Easing.quad)),
      loopValue(op, blob.durO, blob.delay * 0.3, Easing.inOut(Easing.sin)),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [x, y, sc, op, blob]);

  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: [-blob.rangeX, blob.rangeX] });
  const translateY = y.interpolate({ inputRange: [0, 1], outputRange: [blob.rangeY, -blob.rangeY] });
  const scale = sc.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.28] });
  const opacity = op.interpolate({ inputRange: [0, 1], outputRange: [blob.opacity * 0.6, blob.opacity] });
  const rotate = x.interpolate({ inputRange: [0, 1], outputRange: [`${-blob.spin}deg`, `${blob.spin}deg`] });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: blob.cx - blob.r,
        top: blob.cy - blob.r * blob.squash,
        width: blob.r * 2,
        height: blob.r * 2 * blob.squash,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate }, { scale }],
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={idKey} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={blob.color} stopOpacity="0.95" />
            <Stop offset="50%" stopColor={blob.color} stopOpacity="0.5" />
            <Stop offset="100%" stopColor={blob.color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50" cy="50" rx="50" ry="50" fill={`url(#${idKey})`} />
      </Svg>
    </Animated.View>
  );
}

const MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ORB_SIZE = 92;

// Gecmis aylarin kuresi: o ayin kayitlari renklerine gore sabit (animasyonsuz) kure.
function MonthOrb({ monthKey, monthEntries, onPress }) {
  const { slots, dominantMood, tie } = useMemo(() => {
    const counts = new Map();
    monthEntries.forEach((entry) => {
      const mood = MOOD_MAP[entry.moodKey];
      if (!mood) return;
      counts.set(entry.moodKey, (counts.get(entry.moodKey) || 0) + 1);
    });
    const items = [...counts.entries()]
      .map(([key, count]) => ({ key, count, color: MOOD_MAP[key].color }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const total = items.reduce((sum, item) => sum + item.count, 0) || 1;
    // Leke sayısı kayıt sayısını aşmasın: tek kayıt = tek, saf renk.
    const SLOTS = Math.min(6, total);
    const allocation = items.map((item) => Math.min(item.count, Math.max(1, Math.round((item.count / total) * SLOTS))));
    const list = [];
    items.forEach((item, i) => {
      const tones = expandTones(item.color);
      for (let k = 0; k < allocation[i]; k += 1) {
        list.push({ color: tones[k % tones.length], share: item.count / total });
      }
    });
    return {
      slots: list.slice(0, 8),
      dominantMood: items[0] ? MOOD_MAP[items[0].key] : null,
      tie: items.length > 1 && items[0].count === items[1].count,
    };
  }, [monthEntries]);

  const [year, month] = monthKey.split("-").map(Number);
  const c = ORB_SIZE / 2;
  const base = dominantMood?.color || "#150F0E";

  return (
    <TouchableOpacity
      style={styles.orbItem}
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${MONTH_NAMES[month - 1]} ${year}, ${monthEntries.length} kayıt${tie ? ", karışık" : dominantMood ? `, çoğunlukla ${dominantMood.label}` : ""}. Girişleri görmek için dokun.`}
    >
      <View style={styles.orbWrap}>
        <Svg width={ORB_SIZE} height={ORB_SIZE}>
          <Defs>
            <RadialGradient id={`orb-base-${monthKey}`} cx="42%" cy="38%" r="75%">
              <Stop offset="0%" stopColor={base} stopOpacity="0.5" />
              <Stop offset="55%" stopColor="#2B2220" stopOpacity="1" />
              <Stop offset="100%" stopColor="#150F0E" stopOpacity="1" />
            </RadialGradient>
            {slots.map((slot, i) => (
              <RadialGradient key={`g${i}`} id={`orb-${monthKey}-${i}`} cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={slot.color} stopOpacity="0.95" />
                <Stop offset="50%" stopColor={slot.color} stopOpacity="0.5" />
                <Stop offset="100%" stopColor={slot.color} stopOpacity="0" />
              </RadialGradient>
            ))}
            <RadialGradient id={`orb-gloss-${monthKey}`} cx="34%" cy="28%" r="42%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.4" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx={c} cy={c} r={c} fill={`url(#orb-base-${monthKey})`} />
          {slots.map((slot, i) => {
            const angle = (i / Math.max(1, slots.length)) * Math.PI * 2 + i * 0.9;
            const dist = 8 + ((i * 13) % 20);
            const r = (22 + ((i * 7) % 16)) * (0.9 + slot.share * 0.5);
            return (
              <Ellipse
                key={`e${i}`}
                cx={c + Math.cos(angle) * dist}
                cy={c + Math.sin(angle) * dist}
                rx={r}
                ry={r * (0.8 + ((i * 3) % 4) * 0.07)}
                fill={`url(#orb-${monthKey}-${i})`}
                opacity={0.85}
              />
            );
          })}
          <Ellipse cx={c * 0.78} cy={c * 0.66} rx={26} ry={17} fill={`url(#orb-gloss-${monthKey})`} />
          <Circle cx={c} cy={c} r={c - 1} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={1.5} />
        </Svg>
      </View>
      <Text style={styles.orbMonth}>
        {MONTH_NAMES[month - 1]}
        {year !== new Date().getFullYear() ? ` ${year}` : ""}
      </Text>
      <Text style={styles.orbMood} numberOfLines={1}>
        {tie ? "Karışık" : dominantMood ? dominantMood.label : ""}
      </Text>
      <Text style={styles.orbCount}>{monthEntries.length} kayıt ›</Text>
    </TouchableOpacity>
  );
}

function MonthDetailModal({ month, onClose, onDelete }) {
  const [openEntry, setOpenEntry] = useState(null);
  if (!month) return null;
  const [year, mon] = month.key.split("-").map(Number);
  const list = [...month.list].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.ts - a.ts));
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.detailOverlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.monthSheet}>
          <View style={styles.modalHandle} />
          <Text style={styles.monthTitle}>{MONTH_NAMES[mon - 1]} {year}</Text>
          <Text style={styles.monthSub}>{list.length} ruh hali kaydı</Text>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
            {list.map((entry) => {
              const meta = MOOD_MAP[entry.moodKey];
              const day = new Date(`${entry.date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
              return (
                <TouchableOpacity key={entry.id || entry.ts} activeOpacity={0.8} onPress={() => setOpenEntry(entry)} style={styles.monthEntry} accessibilityRole="button" accessibilityLabel={`${meta.label} kaydını oku`}>
                  <View style={[styles.historyIconWrap, { backgroundColor: `${meta.color}22` }]}>
                    <MoodDot color={meta.color} size={22} />
                  </View>
                  <View style={styles.historyBody}>
                    <View style={styles.historyTopRow}>
                      <View style={[styles.historyMoodBadge, { backgroundColor: `${meta.color}20` }]}>
                        <Text style={[styles.historyMoodLabel, { color: "#51392D" }]}>{meta.label}</Text>
                      </View>
                      <Text style={styles.historyDate}>{day}</Text>
                    </View>
                    <Text style={entry.note ? styles.historyNote : styles.monthNoNote} numberOfLines={2}>{entry.note || "Bu güne not yazmadın"}</Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#C9B8AC" style={{ alignSelf: "center" }} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <TouchableOpacity style={styles.monthClose} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.detailButtonText}>Kapat</Text>
          </TouchableOpacity>
        </View>
        <EntryDetailModal entry={openEntry} visible={!!openEntry} onClose={() => setOpenEntry(null)} onDelete={onDelete ? async (e) => { if (await onDelete(e)) setOpenEntry(null); } : undefined} />
      </View>
    </Modal>
  );
}

const ORB_INTRO_KEY = "mood_orb_intro_seen_v2";

function OrbIntroModal({ visible, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.detailOverlay, { justifyContent: "center", paddingHorizontal: 24 }]}>
        <View style={styles.introCard}>
          <View style={styles.introOrb}>
            <Svg width={64} height={64}>
              <Defs>
                <RadialGradient id="intro-orb" cx="40%" cy="35%" r="70%">
                  <Stop offset="0%" stopColor="#C084FC" />
                  <Stop offset="55%" stopColor="#60A5FA" />
                  <Stop offset="100%" stopColor="#2B2220" />
                </RadialGradient>
              </Defs>
              <Circle cx={32} cy={32} r={31} fill="url(#intro-orb)" />
            </Svg>
          </View>
          <Text style={styles.introTitle}>Aylık kürelerin</Text>
          <Text style={styles.introText}>
            Her ay kaydettiğin ruh halleri renklerine göre bir küreye dönüşür ve burada saklanır.
          </Text>
          <Text style={styles.introText}>
            Bir küreye dokunursan o ayda neler yazdığını, hangi gün nasıl hissettiğini tek tek görebilirsin.
          </Text>
          <TouchableOpacity style={styles.monthClose} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.detailButtonText}>Anladım</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function MonthOrbs({ entries, loadFailed = false, onDelete }) {
  const [selectedKey, setSelectedKey] = useState(null);
  const [introSeen, setIntroSeen] = useState(true);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(ORB_INTRO_KEY)
      .then((v) => { if (alive) setIntroSeen(v === "1"); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const months = useMemo(() => {
    const groups = new Map();
    entries.forEach((entry) => {
      const key = String(entry.date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(key)) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    });
    return [...groups.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, list]) => ({ key, list }));
  }, [entries]);
  const selected = months.find((m) => m.key === selectedKey) || null;
  // Tanıtım yalnızca gösterecek küre varken ve başka bir pencere açık değilken çıkar.
  const [introDismissed, setIntroDismissed] = useState(false);
  const introVisible = !introSeen && !introDismissed && months.length > 0 && !selected;
  const closeIntro = () => {
    setIntroDismissed(true);
    AsyncStorage.setItem(ORB_INTRO_KEY, "1").catch(() => {});
  };

  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fade]);

  if (months.length === 0) {
    return (
      <Animated.View style={[styles.section, styles.sectionCompact, { opacity: fade }]}>
        <Text style={styles.sectionLabel}>AYLIK KÜRELERİN</Text>
        <Text style={styles.orbEmpty}>
          {loadFailed ? "Kayıtların şu an yüklenemedi." : "İlk kaydını yapınca ayın küresi burada saklanır."}
        </Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.section, styles.sectionCompact, { opacity: fade }]}>
      <Text style={styles.sectionLabel}>AYLIK KÜRELERİN · GİRİŞLERİ GÖRMEK İÇİN DOKUN</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orbRow}>
        {months.map((month) => (
          <MonthOrb key={month.key} monthKey={month.key} monthEntries={month.list} onPress={() => setSelectedKey(month.key)} />
        ))}
      </ScrollView>
      <MonthDetailModal month={selected} onClose={() => setSelectedKey(null)} onDelete={onDelete} />
      <OrbIntroModal visible={introVisible} onClose={closeIntro} />
    </Animated.View>
  );
}

function TrendSphere({ entries }) {
  const recentEntries = useMemo(() => {
    const cutoff = addDays(new Date(), -29);
    return entries.filter((entry) => new Date(entry.date) >= cutoff);
  }, [entries]);

  // Renk plani: hangi renk kuredeki 9 lekenin kacini alir.
  // Pay = son secimler daha agir (yaklasik 1 haftalik yari omur) + secilme sikligi.
  const plan = useMemo(() => {
    const weights = new Map();
    const nowMs = Date.now();
    recentEntries.forEach((entry) => {
      const color = MOOD_MAP[entry.moodKey]?.color;
      if (!color) return;
      const ageDays = Math.max(0, (nowMs - new Date(entry.date).getTime()) / 86400000);
      weights.set(color, (weights.get(color) || 0) + Math.exp(-ageDays / 7));
    });
    const SLOTS = Math.min(9, recentEntries.length);
    const items = [...weights.entries()]
      .map(([color, w]) => ({ color, w }))
      .sort((x, y) => y.w - x.w)
      .slice(0, Math.min(5, SLOTS));
    if (items.length === 0) return { slots: [], dominant: null };

    const total = items.reduce((sum, item) => sum + item.w, 0);
    const counts = items.map((item) => Math.max(1, Math.round((item.w / total) * SLOTS)));
    let diff = SLOTS - counts.reduce((sum, c) => sum + c, 0);
    // toplam tam 9 olsun: farki en baskin renkten ekle/cikar
    for (let guard = 0; diff !== 0 && guard < 20; guard += 1) {
      if (diff > 0) {
        counts[0] += 1;
        diff -= 1;
      } else {
        const idx = counts.indexOf(Math.max(...counts));
        if (counts[idx] <= 1) break;
        counts[idx] -= 1;
        diff += 1;
      }
    }

    // Her renk icin ton listesi; ayni renkler yan yana gelmesin diye sirayla dagit.
    const perColor = items.map((item, i) => {
      const tones = expandTones(item.color);
      return Array.from({ length: counts[i] }, (_, k) => ({
        color: tones[k % tones.length],
        share: item.w / total,
      }));
    });
    const slots = [];
    for (let round = 0; slots.length < SLOTS && round < SLOTS; round += 1) {
      perColor.forEach((list) => {
        if (list[round] && slots.length < SLOTS) slots.push(list[round]);
      });
    }
    return { slots, dominant: items[0].color };
  }, [recentEntries]);

  const hasMoods = plan.slots.length > 0;

  const blobs = useMemo(() => {
    if (!hasMoods) return [];
    const count = plan.slots.length;
    return plan.slots.map((slot, i) => {
      const angle = (i / count) * Math.PI * 2 + i * 0.9;
      const dist = 18 + ((i * 29) % 52);
      return {
        cx: SPHERE_C + Math.cos(angle) * dist,
        cy: SPHERE_C + Math.sin(angle) * dist,
        // baskin renk daha genis leke olusturur
        r: (52 + ((i * 17) % 42)) * (0.9 + slot.share * 0.5),
        squash: 0.8 + ((i * 7) % 5) * 0.07,
        color: slot.color,
        rangeX: 22 + ((i * 11) % 22),
        rangeY: 20 + ((i * 13) % 24),
        durX: 3800 + ((i * 937) % 3400),
        durY: 4300 + ((i * 1291) % 3600),
        durS: 3200 + ((i * 677) % 2800),
        durO: 3000 + ((i * 811) % 3000),
        delay: (i * 260) % 1400,
        opacity: 0.55 + ((i * 3) % 4) * 0.1,
        spin: 8 + ((i * 5) % 18),
      };
    });
  }, [hasMoods, plan]);

  const baseTint = plan.dominant || "#150F0E";

  return (
    <View style={styles.trendWrap}>
      <View style={[styles.trendGlow, !hasMoods && { backgroundColor: "#150F0E", opacity: 0.08 }]} />
      <View style={styles.trendSphere}>
        {/* derinlik: koyu radyal zemin */}
        <Svg width={SPHERE_SIZE} height={SPHERE_SIZE} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="trend-base" cx="42%" cy="38%" r="75%">
              <Stop offset="0%" stopColor={baseTint} stopOpacity="0.55" />
              <Stop offset="55%" stopColor="#2B2220" stopOpacity="1" />
              <Stop offset="100%" stopColor="#150F0E" stopOpacity="1" />
            </RadialGradient>
          </Defs>
          <Circle cx={SPHERE_C} cy={SPHERE_C} r={SPHERE_C} fill="url(#trend-base)" />
        </Svg>

        {blobs.map((blob, index) => (
          <FluidBlob key={`blob-${index}`} blob={blob} idKey={`blob-g-${index}`} />
        ))}

        {/* cam kuresi parlaklik + kenar halka */}
        <Svg width={SPHERE_SIZE} height={SPHERE_SIZE} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="trend-gloss" cx="34%" cy="28%" r="42%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.42" />
              <Stop offset="70%" stopColor="#FFFFFF" stopOpacity="0.05" />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx={SPHERE_C * 0.78} cy={SPHERE_C * 0.66} rx={66} ry={44} fill="url(#trend-gloss)" />
          <Circle
            cx={SPHERE_C}
            cy={SPHERE_C}
            r={SPHERE_C - 1}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth={2}
          />
        </Svg>
      </View>
    </View>
  );
}

function EntryDetailModal({ entry, visible, onClose, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useEffect(() => { setConfirmDelete(false); }, [entry, visible]);
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scaleAnim, { toValue: 1, friction: 7, tension: 90, useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      scaleAnim.setValue(0.85);
      opacityAnim.setValue(0);
    }
  }, [visible, opacityAnim, scaleAnim]);

  if (!entry) return null;

  const moodMeta = MOOD_MAP[entry.moodKey];
  const date = new Date(entry.ts);
  const fullDate = date.toLocaleDateString("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[styles.detailOverlay, { opacity: opacityAnim }]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <Animated.View style={[styles.detailCard, { opacity: opacityAnim, transform: [{ scale: scaleAnim }] }]}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
          <View style={[styles.detailMoodWrap, { backgroundColor: `${moodMeta.color}18`, borderColor: `${moodMeta.color}30` }]}>
            <MoodDot color={moodMeta.color} size={40} />
          </View>
          <Text style={[styles.detailMoodTitle, { color: "#51392D" }]}>{moodMeta.label}</Text>
          <Text style={styles.detailMoodDesc}>{moodMeta.desc}</Text>
          <Text style={styles.detailDate}>{fullDate} • {time}</Text>
          {entry.note ? (
            <ScrollView style={styles.detailNoteScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.detailNote}>{entry.note}</Text>
            </ScrollView>
          ) : (
            <View style={styles.detailEmptyWrap}>
              <Text style={styles.detailEmptyText}>Bu güne not yazmadın</Text>
            </View>
          )}
          <TouchableOpacity style={[styles.detailButton, { backgroundColor: PRIMARY }]} onPress={onClose} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel="Kaydı kapat">
            <Text style={styles.detailButtonText}>Tamam</Text>
          </TouchableOpacity>
          {onDelete && entry?.id ? (
            <TouchableOpacity
              style={styles.deleteLink}
              accessibilityRole="button"
              accessibilityLabel={confirmDelete ? "Silmeyi onayla" : "Bu kaydı sil"}
              onPress={() => {
                if (!confirmDelete) { setConfirmDelete(true); return; }
                onDelete(entry);
              }}
            >
              <Text style={styles.deleteLinkText}>{confirmDelete ? "Emin misin? Geri alınamaz. Silmek için tekrar dokun." : "Bu kaydı sil"}</Text>
            </TouchableOpacity>
          ) : null}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

// Bugun kayit yoksa dolu "+" ve yavas atan halka; kayit varsa sade kalem.
function TodayAction({ done }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (done) return undefined;
    let loop;
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || !active) return;
      loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
      loop.start();
    }).catch(() => {});
    return () => {
      active = false;
      loop?.stop();
      pulse.setValue(0);
    };
  }, [done, pulse]);

  if (done) return <View style={styles.todayActionDone}><MaterialIcons name="edit" size={18} color={PRIMARY} /></View>;

  const breathe = pulse.interpolate({ inputRange: [0, 0.25, 0.5, 1], outputRange: [1, 1.1, 1, 1] });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });
  return (
    <View style={styles.todayActionWrap}>
      <Animated.View pointerEvents="none" style={[styles.todayHalo, { opacity, transform: [{ scale }] }]} />
      <Animated.View style={[styles.todayAction, { transform: [{ scale: breathe }] }]}><MaterialIcons name="add" size={28} color="#FFFFFF" /></Animated.View>
    </View>
  );
}

function LogMoodModal({ visible, todayEntry, onSave, onClose, saving, error }) {
  const insets = useSafeAreaInsets();
  const [selectedMoodKey, setSelectedMoodKey] = useState(todayEntry?.moodKey || null);
  const [note, setNote] = useState(todayEntry?.note || "");
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(500)).current;

  useEffect(() => {
    setSelectedMoodKey(todayEntry?.moodKey || null);
    setNote(todayEntry?.note || "");
  }, [todayEntry, visible]);

  useEffect(() => {
    if (visible) {
      Animated.spring(slideAnim, { toValue: 0, friction: 9, tension: 70, useNativeDriver: true }).start();
    } else {
      slideAnim.setValue(500);
    }
  }, [slideAnim, visible]);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const canSubmit = Boolean(selectedMoodKey && !saving);

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={onClose} />
        <KeyboardAvoidingView
          style={styles.modalKeyboardWrap}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Animated.View
            style={[
              styles.modalSheet,
              {
                transform: [{ translateY: slideAnim }],
                marginBottom: 0,
                maxHeight: "68%",
              },
            ]}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScrollContent}
            >
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>{todayEntry ? "Bugünü Güncelle" : "Bugün Nasıl Hissediyorsun?"}</Text>

              <View style={styles.modalMoodGrid}>
                {MOODS.map((mood) => (
                  <TouchableOpacity
                    key={mood.key}
                    style={[
                      styles.modalMoodButton,
                      selectedMoodKey === mood.key && {
                        borderColor: mood.color,
                        backgroundColor: `${mood.color}14`,
                      },
                    ]}
                    onPress={() => setSelectedMoodKey(mood.key)}
                    activeOpacity={0.82}
                    accessibilityRole="button"
                    accessibilityLabel={`${mood.label}. ${mood.desc}`}
                    accessibilityState={{ selected: selectedMoodKey === mood.key }}
                  >
                    <MoodDot color={mood.color} size={28} />
                    <Text style={[styles.modalMoodLabel, selectedMoodKey === mood.key && { color: "#51392D", fontWeight: "700" }]}>
                      {mood.label}
                    </Text>
                    {selectedMoodKey === mood.key ? (
                      <Text style={[styles.modalMoodDesc, { color: "#7A665A" }]}>{mood.desc}</Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={formFieldStyle(styles.modalNoteInput, true)}
                placeholder="İstersen birkaç kelime yaz…"
                placeholderTextColor="#94A3B8"
                value={note}
                onChangeText={setNote}
                multiline
                textAlignVertical="top"
                maxLength={2000}
                accessibilityLabel="Bugünün notu, isteğe bağlı"
              />
              <Text style={styles.noteCounter}>{note.length}/2000</Text>
              <Text style={styles.safetyNote}>Zor bir gün mü? Uzmanlarımıza yazabilirsin · Acil durumda 112'yi ara.</Text>
              {error ? <Text style={styles.errorText} accessibilityLiveRegion="polite">{error}</Text> : null}
            </ScrollView>
            <View
              style={[
                styles.modalFooter,
                { paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 12) },
              ]}
            >
              <TouchableOpacity
                style={[styles.modalSaveButton, !canSubmit && styles.modalSaveButtonDisabled]}
                disabled={!canSubmit}
                onPress={() => {
                  if (!canSubmit) return;
                  onSave(selectedMoodKey, note.trim());
                }}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="Ruh halini kaydet"
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSaveButtonText}>Kaydet</Text>
                )}
              </TouchableOpacity>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export default function MoodHistoryScreen() {
  const insets = useSafeAreaInsets();
  const headerAnim = useRef(new Animated.Value(0)).current;
  const [entries, setEntries] = useState([]);
  const [consent, setConsent] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadEntries = useCallback(async (withRefresh = false) => {
    if (withRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const { data: currentConsent } = await apiClient.get("/health-consent");
      setConsent(currentConsent);
      if (currentConsent?.granted !== true) return;
      const { data } = await apiClient.get("/mood-entries");
      setEntries(normalizeEntries(data?.items));
      setLoadError(false);
      headerAnim.setValue(0);
      Animated.timing(headerAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    } catch {
      // Kayıtlar yüklenemediyse eldeki veriyi silme; kullanıcıya haber ver.
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [headerAnim]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const streak = calcStreak(entries);
  const todayEntry = entries.find((entry) => entry.date === todayStr()) || null;
  const todayMoodMeta = todayEntry ? MOOD_MAP[todayEntry.moodKey] : null;

  const deleteEntry = useCallback(async (entry) => {
    try {
      await apiClient.delete(`/mood-entries/${entry.id}`);
      setEntries((prev) => prev.filter((item) => item.id !== entry.id));
      return true;
    } catch {
      setLoadError(true);
      return false;
    }
  }, []);

  const openLog = useCallback(() => {
    setSaveError(null);
    setShowModal(true);
  }, []);

  useEffect(() => {
    if (!savedToast) return undefined;
    const timer = setTimeout(() => setSavedToast(false), 2600);
    return () => clearTimeout(timer);
  }, [savedToast]);

  const saveEntry = useCallback(async (moodKey, note) => {
    if (!moodKey) return;
    setSaving(true);
    setSaveError(null);
    try {
      const { data } = await apiClient.post("/mood-entries", {
        mood_key: moodKey,
        note: note || null,
        recorded_on: todayStr(),
      });
      const normalizedItem = normalizeEntries([data?.item])[0];
      if (normalizedItem) {
        setEntries((prev) => {
          const rest = prev.filter((entry) => entry.date !== normalizedItem.date);
          return [...rest, normalizedItem];
        });
      }
      setShowModal(false);
      setSavedToast(true);
    } catch {
      setSaveError("Kaydedilemedi. İnternetini kontrol edip tekrar dene. Yazdıkların burada duruyor.");
    } finally {
      setSaving(false);
    }
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <AppHeader title="Ruh Hali" variant="standard" showBack onBackPress={() => router.back()} />
        <View style={styles.loadingWrap}>
          <SnakeLoader />
        </View>
      </SafeAreaView>
    );
  }

  if (consent?.granted !== true) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right", "bottom"]}>
        <AppHeader title="Ruh Hali" variant="standard" showBack onBackPress={() => router.back()} />
        <HealthConsentGate consent={consent} onChange={() => loadEntries()} onRetry={() => loadEntries()} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Ruh Hali" variant="standard" showBack onBackPress={() => router.back()} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
        refreshControl={<SnakeRefreshControl refreshing={refreshing} onRefresh={() => loadEntries(true)} tintColor={PRIMARY} />}
      >
        {loadError ? (
          <View style={styles.loadBanner} accessibilityLiveRegion="polite">
            <Text style={styles.loadBannerText}>Kayıtların yüklenemedi.</Text>
            <TouchableOpacity onPress={() => loadEntries(true)} accessibilityRole="button" accessibilityLabel="Kayıtları tekrar yükle" style={styles.loadBannerButton}>
              <Text style={styles.loadBannerButtonText}>Tekrar dene</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <TouchableOpacity accessibilityRole="button" accessibilityLabel={todayEntry ? "Bugünkü ruh hali kaydını güncelle" : "Bugünkü ruh halini kaydet"} activeOpacity={0.85} onPress={openLog} style={[styles.todayCard, !todayEntry && styles.todayCardOpen]}>
          <LinearGradient colors={["#F7E5D8", "#FCF4ED", "#F0E7E1"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View style={styles.todayMark}>{todayMoodMeta ? <MoodDot color={todayMoodMeta.color} size={24} /> : <MaterialIcons name="favorite-border" size={23} color={PRIMARY} />}</View>
          <View style={styles.todayCopy}>
            <Text style={styles.todayEyebrow}>BUGÜN</Text>
            <Text style={styles.todayTitle}>{todayMoodMeta ? todayMoodMeta.label : "Nasıl hissediyorsun?"}</Text>
            <Text style={styles.todayHint} numberOfLines={2}>{todayEntry ? todayEntry.note || "Bugünkü kaydını güncelle." : "Kendine bir an ayır, hislerini not et."}</Text>
          </View>
          <TodayAction done={!!todayEntry} />
        </TouchableOpacity>

        <View style={styles.sectionFirst}>
          <Text style={styles.sectionLabel}>BU HAFTA</Text>
          <View style={styles.card}>
            <WeeklyStrip entries={entries} onSelect={setSelectedEntry} />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>GÜNLÜK SERİ</Text>
          <Animated.View
            style={[
              styles.streakCardOuter,
              {
                opacity: headerAnim,
                transform: [
                  {
                    translateY: headerAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [20, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <StreakCard
              streak={streak}
              caption={
                streak === 0
                  ? "İstediğin zaman bir kayıtla başlayabilirsin."
                  : streak === 1
                    ? "İlk adım atıldı, devam et."
                    : streak < 7
                      ? "Güzel gidiyorsun. Kendine zaman ayırmaya devam et."
                      : streak < 30
                        ? "Bir haftayı geçtin. Kendine zaman ayırman güzel."
                        : "Uzun süredir kendinle temas halindesin, bu çok kıymetli."
              }
            />
          </Animated.View>
        </View>

        <View style={[styles.section, styles.sectionCompact]}>
          <Text style={styles.sectionLabel}>DUYGU RENKLERİN</Text>
          <View accessible accessibilityLabel="Son 30 günün ruh hali küresi" style={[styles.card, styles.sphereCard]}>
            <TrendSphere entries={entries} />
            <Text style={styles.sphereHint}>Son 30 günün ruh hali</Text>
          </View>
        </View>

        <MonthOrbs entries={entries} loadFailed={loadError} onDelete={deleteEntry} />

      </ScrollView>

      <LogMoodModal
        visible={showModal}
        todayEntry={todayEntry}
        onSave={saveEntry}
        onClose={() => !saving && setShowModal(false)}
        saving={saving}
        error={saveError}
      />
      <EntryDetailModal entry={selectedEntry} visible={!!selectedEntry} onClose={() => setSelectedEntry(null)} onDelete={async (e) => { if (await deleteEntry(e)) setSelectedEntry(null); }} />
      {savedToast ? (
        <View pointerEvents="none" style={styles.savedToast}>
          <Text style={styles.savedToastText}>Kaydedildi. Kendine zaman ayırdığın için teşekkürler.</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  todayCard: { marginHorizontal: 16, padding: 18, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: "#E5CCB9", overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12 },
  todayCardOpen: { borderWidth: 1.5, borderColor: PRIMARY },
  todayMark: { width: 44, height: 44, borderRadius: 15, backgroundColor: "#FFFFFF90", alignItems: "center", justifyContent: "center" },
  todayCopy: { flex: 1, minWidth: 0 },
  todayEyebrow: { color: "#8C6C56", fontSize: 11, fontWeight: "600", letterSpacing: 1.2, marginBottom: 4 },
  todayTitle: { color: "#51392D", fontSize: 17, lineHeight: 24, fontWeight: "600", letterSpacing: -0.3 },
  todayHint: { color: "#7C6A5E", fontSize: 12, lineHeight: 17, marginTop: 4 },
  todayActionWrap: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  todayHalo: { position: "absolute", width: 48, height: 48, borderRadius: 24, backgroundColor: PRIMARY },
  todayAction: { width: 48, height: 48, borderRadius: 24, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center", elevation: 4, shadowColor: PRIMARY, shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  todayActionDone: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#FFFFFF90", alignItems: "center", justifyContent: "center" },
  streakTopRow: { flexDirection: "row", alignItems: "center" },
  sphereCard: { backgroundColor: "#FBF8F4", paddingTop: 2, paddingBottom: 14 },
  sphereHint: { color: "#7C6A5E", fontSize: 11, lineHeight: 16, textAlign: "center" },
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingTop: 16 },
  card: { backgroundColor: "#FFFFFF", borderRadius: 18, marginHorizontal: 16, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  streakCardOuter: {
    marginHorizontal: 16,
  },
  streakCard: { borderRadius: 18, backgroundColor: "#FAF7F3", overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  streakGradient: { padding: 16, overflow: "hidden" },
  streakFlame: { fontSize: 23, marginRight: 12 },
  streakNumberRow: {
    flexDirection: "row",
    alignItems: "flex-end",
  },
  streakBigValue: { fontSize: 34, lineHeight: 40, fontWeight: "600", color: "#FFFFFF", letterSpacing: -1 },
  streakDayText: { fontSize: 13, fontWeight: "500", color: "#F3DFD6", marginLeft: 5, marginBottom: 5 },
  streakSubText: { flex: 1, fontSize: 11, lineHeight: 17, color: "#F3DFD6", marginLeft: 14, textAlign: "right" },
  streakProgressWrap: { width: "100%", marginTop: 12 },
  streakProgressTrack: { height: 3, backgroundColor: "#FFFFFF30", borderRadius: 2, overflow: "hidden" },
  streakProgressBar: { height: 3, borderRadius: 2, backgroundColor: "#FFFFFF" },
  streakProgressText: { fontSize: 11, lineHeight: 16, color: "#F3DFD6", textAlign: "right", marginTop: 5 },
  streakFooter: { padding: 14 },
  milestoneRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  milestoneChip: {
    alignItems: "center",
    gap: 5,
  },
  milestoneChipDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: "#DED4CC", alignItems: "center", justifyContent: "center" },
  milestoneChipDotActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  milestoneChipCheck: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },
  milestoneChipLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#8A95A6",
  },
  milestoneChipLabelActive: { color: PRIMARY },
  streakCaption: { fontSize: 12, color: "#7C6A5E", textAlign: "center", marginTop: 10, lineHeight: 17 },
  section: { marginTop: 22 },
  sectionCompact: { marginTop: 22 },
  sectionFirst: { marginTop: 22 },
  orbEmpty: { paddingHorizontal: 18, fontSize: 13, color: "#94A3B8" },
  orbRow: { gap: 12, paddingHorizontal: 16, paddingVertical: 6 },
  orbItem: { alignItems: "center", width: ORB_SIZE + 28, paddingVertical: 14, paddingHorizontal: 14, backgroundColor: "#FBF8F4", borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  orbWrap: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    overflow: "hidden",
  },
  orbMonth: { marginTop: 10, fontSize: 14, fontWeight: "700", color: "#51392D" },
  orbMood: { marginTop: 1, fontSize: 12, fontWeight: "600", color: "#7C6A5E" },
  introCard: { width: "100%", maxWidth: 420, alignSelf: "center", backgroundColor: "#FFFFFF", borderRadius: 24, padding: 22, alignItems: "center" },
  introOrb: { marginBottom: 12 },
  introTitle: { fontSize: 18, fontWeight: "700", color: "#382C27", marginBottom: 8 },
  introText: { fontSize: 13, lineHeight: 20, color: "#6F5E54", textAlign: "center", marginBottom: 8 },
  deleteLink: { alignSelf: "center", marginTop: 12, paddingVertical: 8, paddingHorizontal: 12 },
  deleteLinkText: { fontSize: 12, color: "#A93226", textAlign: "center" },
  noteCounter: { fontSize: 11, color: "#7C6A5E", textAlign: "right", marginBottom: 8 },
  safetyNote: { fontSize: 12, lineHeight: 18, color: "#7C6A5E", textAlign: "center", marginTop: 4, marginBottom: 6 },
  errorText: { fontSize: 13, lineHeight: 19, color: "#A93226", textAlign: "center", marginTop: 6, marginBottom: 4 },
  loadBanner: { marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: "#FBEDE6", borderWidth: StyleSheet.hairlineWidth, borderColor: "#E5CCB9", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  loadBannerText: { flex: 1, color: "#7A4B3A", fontSize: 13 },
  loadBannerButton: { minHeight: 36, paddingHorizontal: 14, borderRadius: 12, backgroundColor: PRIMARY, alignItems: "center", justifyContent: "center" },
  loadBannerButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "600" },
  savedToast: { position: "absolute", left: 20, right: 20, bottom: 28, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: "#51392D", alignItems: "center" },
  savedToastText: { color: "#FFFFFF", fontSize: 13, textAlign: "center" },
  orbCount: { marginTop: 2, fontSize: 11, color: "#7C6A5E" },
  monthSheet: { width: "100%", maxWidth: 560, maxHeight: "80%", alignSelf: "center", backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  monthTitle: { fontSize: 18, fontWeight: "700", color: "#382C27", textAlign: "center" },
  monthSub: { fontSize: 12, color: "#A08B7B", textAlign: "center", marginTop: 2, marginBottom: 14 },
  monthEntry: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: "#FBF8F4", borderRadius: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  monthNoNote: { fontSize: 12, color: "#CBD5E1" },
  monthClose: { alignSelf: "stretch", minHeight: 50, marginTop: 14, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 24, alignItems: "center", justifyContent: "center" },
  sectionLabel: { fontSize: 11, fontWeight: "600", color: "#938378", letterSpacing: 1, marginBottom: 10, paddingHorizontal: 18 },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  weekDayCol: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 12 },
  weekDayToday: {
    backgroundColor: `${PRIMARY}0D`,
  },
  weekDayLabel: {
    fontSize: 11,
    color: "#6B7A90",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  weekDayLabelToday: {
    color: PRIMARY,
  },
  weekDayNumber: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },
  weekDayNumberToday: {
    color: PRIMARY,
    fontWeight: "800",
  },
  weekDayCircle: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "#E6E0DA", backgroundColor: "#FBF9F6", alignItems: "center", justifyContent: "center", marginTop: 2 },
  weekDayCircleToday: {
    borderColor: PRIMARY,
    borderStyle: "dashed",
  },
  weekDayFuture: {
    opacity: 0.35,
  },
  weekDayPlaceholder: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#CBD5E1",
  },
  weekDayPlaceholderToday: {
    backgroundColor: PRIMARY,
  },
  trendWrap: { alignItems: "center", justifyContent: "center", height: 186 },
  trendGlow: { position: "absolute", width: 180, height: 180, borderRadius: 90, backgroundColor: PRIMARY, opacity: 0.08 },
  trendSphere: { width: 210, height: 210, borderRadius: 105, transform: [{scale: 0.8}], overflow: "hidden", backgroundColor: "#150F0E" },
  historyIconWrap: { width: 40, height: 40, borderRadius: 14, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  historyBody: {
    flex: 1,
  },
  historyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  historyMoodBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  historyMoodLabel: { fontWeight: "600", fontSize: 12 },
  historyDate: {
    fontSize: 12,
    color: "#6B7A90",
    fontWeight: "500",
    marginLeft: "auto",
  },
  historyNote: { fontSize: 12, color: COLORS.textSoft, lineHeight: 19 },
  detailOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    paddingHorizontal: 0,

    padding: 0, paddingBottom: 0,
  },
  detailCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    padding: 28,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 24,
    elevation: 0,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0,
  },
  detailMoodWrap: { width: 56, height: 56, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1, marginBottom: 12 },
  detailMoodTitle: { fontSize: 17, fontWeight: "600", textAlign: "center", marginBottom: 4 },
  detailMoodDesc: {
    fontSize: 12,
    color: "#6B7A90",
    textAlign: "center",
    marginBottom: 4,
    fontWeight: "500",
  },
  detailDate: {
    fontSize: 12,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 16,
    fontWeight: "500",
  },
  detailNoteScroll: {
    maxHeight: 360,
    width: "100%",
    marginBottom: 20,
  },
  detailNote: {
    fontSize: 15,
    color: "#334155",
    lineHeight: 24,
    textAlign: "center",
  },
  detailEmptyWrap: {
    paddingVertical: 12,
    marginBottom: 12,
   ...EMPTY_LAYOUT },
  detailEmptyText: {
    fontSize: 13,
    color: "#CBD5E1",
    fontWeight: "500",
   ...EMPTY_DESCRIPTION },
  detailButton: {
    width: "100%",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  detailButtonText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  modalOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  modalKeyboardWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalSheet: { width: "100%", maxWidth: 560, alignSelf: "center", backgroundColor: "#FFFFFF", borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 12, paddingHorizontal: 20 },
  modalScrollContent: {
    paddingBottom: 10,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#E2E8F0",
    alignSelf: "center",
    marginBottom: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: "600", color: COLORS.text, textAlign: "center", marginBottom: 18 },
  modalMoodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
    justifyContent: "center",
  },
  modalMoodButton: { width: "30%", minHeight: 76, alignItems: "center", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, borderColor: "#EEE7E0", backgroundColor: "#FCFAF7", gap: 5 },
  modalMoodLabel: { fontSize: 11, color: COLORS.textSoft, fontWeight: "500", textAlign: "center" },
  modalMoodDesc: {
    fontSize: 11,
    textAlign: "center",
  },
  modalNoteInput: {
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    padding: 14,
    fontSize: 14,
    color: "#1E293B",
    minHeight: 88,
    textAlignVertical: "top",
    marginBottom: 8,
  },
  modalFooter: {
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
  },
  modalSaveButton: { minHeight: 48, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 13, alignItems: "center", justifyContent: "center" },
  modalSaveButtonDisabled: {
    opacity: 0.45,
  },
  modalSaveButtonText: { color: "#FFFFFF", fontWeight: "600", fontSize: 14 },
});
