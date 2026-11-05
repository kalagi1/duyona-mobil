import { formFieldStyle } from "../src/theme/formInput";
import AppHeader from "../components/AppHeader";
import { COLORS } from "../src/theme/colors";
import { FEED } from "../src/theme/feed";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { HEADER_BUTTON_SHAPE } from "../src/theme/header";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { MaterialIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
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
  { key: "great", label: "Harika", desc: "Enerjik, keyifli ve parlak", color: "#4ADE80" },
  { key: "good", label: "İyi", desc: "Dengede ve huzurlu", color: "#60A5FA" },
  { key: "calm", label: "Sakin", desc: "Yumuşak ve dingin", color: "#22C55E" },
  { key: "tired", label: "Yorgun", desc: "Dinlenmeye ihtiyaç var", color: "#FACC15" },
  { key: "anxious", label: "Kaygılı", desc: "Zihin yoğun ve gergin", color: "#FB923C" },
  { key: "low", label: "Düşük", desc: "İçe dönük ve zorlayıcı", color: "#C084FC" },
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
    Animated.loop(
      Animated.sequence([
        Animated.timing(flameAnim, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(flameAnim, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ).start();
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
          {active ? "üst üste\nruh hali kaydı" : "seriyi bugün\nbaşlat"}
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

function WeeklyStrip({ entries }) {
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

        return (
          <View key={key} style={[styles.weekDayCol, isToday && styles.weekDayToday]}>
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
          </View>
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
function MonthOrb({ monthKey, monthEntries }) {
  const { slots, dominantMood } = useMemo(() => {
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
    const SLOTS = 6;
    const allocation = items.map((item) => Math.max(1, Math.round((item.count / total) * SLOTS)));
    const list = [];
    items.forEach((item, i) => {
      const tones = expandTones(item.color);
      for (let k = 0; k < allocation[i]; k += 1) {
        list.push({ color: tones[k % tones.length], share: item.count / total });
      }
    });
    return { slots: list.slice(0, 8), dominantMood: items[0] ? MOOD_MAP[items[0].key] : null };
  }, [monthEntries]);

  const [year, month] = monthKey.split("-").map(Number);
  const c = ORB_SIZE / 2;
  const base = dominantMood?.color || "#0B111C";

  return (
    <View style={styles.orbItem}>
      <View style={styles.orbWrap}>
        <Svg width={ORB_SIZE} height={ORB_SIZE}>
          <Defs>
            <RadialGradient id={`orb-base-${monthKey}`} cx="42%" cy="38%" r="75%">
              <Stop offset="0%" stopColor={base} stopOpacity="0.5" />
              <Stop offset="55%" stopColor="#1B2436" stopOpacity="1" />
              <Stop offset="100%" stopColor="#0B111C" stopOpacity="1" />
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
        {dominantMood ? dominantMood.label : ""}
      </Text>
    </View>
  );
}

function MonthOrbs({ entries }) {
  const months = useMemo(() => {
    const currentKey = todayStr().slice(0, 7);
    const groups = new Map();
    entries.forEach((entry) => {
      const key = String(entry.date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(key) || key >= currentKey) return;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(entry);
    });
    return [...groups.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([key, list]) => ({ key, list }));
  }, [entries]);

  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [fade]);

  if (months.length === 0) {
    return (
      <Animated.View style={[styles.section, styles.sectionCompact, { opacity: fade }]}>
        <Text style={styles.sectionLabel}>GEÇMİŞ AYLARIN KÜRELERİ</Text>
        <Text style={styles.orbEmpty}>Henüz tamamlanmış bir ay yok. Ay bittiğinde küren burada saklanır.</Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.section, styles.sectionCompact, { opacity: fade }]}>
      <Text style={styles.sectionLabel}>GEÇMİŞ AYLARIN KÜRELERİ</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orbRow}>
        {months.map((month) => (
          <MonthOrb key={month.key} monthKey={month.key} monthEntries={month.list} />
        ))}
      </ScrollView>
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
    const items = [...weights.entries()]
      .map(([color, w]) => ({ color, w }))
      .sort((x, y) => y.w - x.w)
      .slice(0, 5);
    if (items.length === 0) return { slots: [], dominant: null };

    const SLOTS = 9;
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

  const baseTint = plan.dominant || "#0B111C";

  return (
    <View style={styles.trendWrap}>
      <View style={[styles.trendGlow, !hasMoods && { backgroundColor: "#0B111C", opacity: 0.08 }]} />
      <View style={styles.trendSphere}>
        {/* derinlik: koyu radyal zemin */}
        <Svg width={SPHERE_SIZE} height={SPHERE_SIZE} style={StyleSheet.absoluteFill}>
          <Defs>
            <RadialGradient id="trend-base" cx="42%" cy="38%" r="75%">
              <Stop offset="0%" stopColor={baseTint} stopOpacity="0.55" />
              <Stop offset="55%" stopColor="#1B2436" stopOpacity="1" />
              <Stop offset="100%" stopColor="#0B111C" stopOpacity="1" />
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

function EntryDetailModal({ entry, visible, onClose }) {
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
          <Text style={[styles.detailMoodTitle, { color: moodMeta.color }]}>{moodMeta.label}</Text>
          <Text style={styles.detailMoodDesc}>{moodMeta.desc}</Text>
          <Text style={styles.detailDate}>{fullDate} • {time}</Text>
          {entry.note ? (
            <ScrollView style={styles.detailNoteScroll} showsVerticalScrollIndicator={false}>
              <Text style={styles.detailNote}>{entry.note}</Text>
            </ScrollView>
          ) : (
            <View style={styles.detailEmptyWrap}>
              <Text style={styles.detailEmptyText}>Not eklenmemiş</Text>
            </View>
          )}
          <TouchableOpacity style={[styles.detailButton, { backgroundColor: moodMeta.color }]} onPress={onClose} activeOpacity={0.85}>
            <Text style={styles.detailButtonText}>Tamam</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function HistoryList({ entries }) {
  const [selectedEntry, setSelectedEntry] = useState(null);
  const sortedEntries = [...entries].sort((a, b) => b.ts - a.ts);

  if (!sortedEntries.length) {
    return (
      <View style={styles.emptyHistory}>
        <MoodDot color="#E2E8F0" size={48} />
        <Text style={styles.emptyHistoryTitle}>Henüz ruh hali kaydı yok.</Text>
        <Text style={styles.emptyHistoryText}>İlk kaydını yapınca geçmişini burada göreceksin.</Text>
      </View>
    );
  }

  return (
    <View style={styles.historyList}>
      {sortedEntries.map((entry) => {
        const moodMeta = MOOD_MAP[entry.moodKey];
        const shortDate = new Date(entry.ts).toLocaleDateString("tr-TR", {
          weekday: "short",
          day: "numeric",
          month: "short",
        });
        return (
          <TouchableOpacity key={entry.id || entry.ts} activeOpacity={0.8} onPress={() => setSelectedEntry(entry)}>
            <View style={styles.historyCard}>
              <View style={[styles.historyIconWrap, { backgroundColor: `${moodMeta.color}22` }]}>
                <MoodDot color={moodMeta.color} size={26} />
              </View>
              <View style={styles.historyBody}>
                <View style={styles.historyTopRow}>
                  <View style={[styles.historyMoodBadge, { backgroundColor: `${moodMeta.color}20` }]}>
                    <Text style={[styles.historyMoodLabel, { color: moodMeta.color }]}>{moodMeta.label}</Text>
                  </View>
                  <Text style={styles.historyDate}>{shortDate}</Text>
                </View>
                {entry.note ? <Text style={styles.historyNote} numberOfLines={2}>{entry.note}</Text> : null}
              </View>
            </View>
          </TouchableOpacity>
        );
      })}

      <EntryDetailModal entry={selectedEntry} visible={!!selectedEntry} onClose={() => setSelectedEntry(null)} />
    </View>
  );
}

function LogMoodModal({ visible, todayEntry, onSave, onClose, saving }) {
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

  const canSubmit = Boolean(selectedMoodKey && note.trim() && !saving);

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
                  >
                    <MoodDot color={mood.color} size={28} />
                    <Text style={[styles.modalMoodLabel, selectedMoodKey === mood.key && { color: mood.color }]}>
                      {mood.label}
                    </Text>
                    {selectedMoodKey === mood.key ? (
                      <Text style={[styles.modalMoodDesc, { color: `${mood.color}CC` }]}>{mood.desc}</Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={formFieldStyle(styles.modalNoteInput, true)}
                placeholder="Bugün nasıl geçti? Birkaç kelime yaz..."
                placeholderTextColor="#94A3B8"
                value={note}
                onChangeText={setNote}
                multiline
                textAlignVertical="top"
                maxLength={300}
              />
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
  const [showPastOrbs, setShowPastOrbs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadEntries = useCallback(async (withRefresh = false) => {
    if (withRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const { data } = await apiClient.get("/mood-entries");
      setEntries(normalizeEntries(data?.items));
      headerAnim.setValue(0);
      Animated.timing(headerAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    } catch {
      if (!withRefresh) {
        setEntries([]);
      }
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

  const saveEntry = useCallback(async (moodKey, note) => {
    if (!moodKey || !note) return;
    setSaving(true);
    try {
      const { data } = await apiClient.post("/mood-entries", {
        mood_key: moodKey,
        note,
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
    } finally {
      setSaving(false);
    }
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
        <AppHeader title="Ruh Hali" variant="standard" showBack onBackPress={() => router.back()} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader title="Ruh Hali" variant="standard" showBack onBackPress={() => router.back()} rightIcon="add" rightIconColor={PRIMARY} onRightPress={() => setShowModal(true)} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadEntries(true)} tintColor={PRIMARY} />}
      >
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={todayEntry ? "Bugünkü ruh hali kaydını güncelle" : "Bugünkü ruh halini kaydet"} activeOpacity={0.85} onPress={() => setShowModal(true)} style={styles.todayCard}>
          <LinearGradient colors={["#F7E5D8", "#FCF4ED", "#F0E7E1"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
          <View style={styles.todayMark}>{todayMoodMeta ? <MoodDot color={todayMoodMeta.color} size={24} /> : <MaterialIcons name="favorite-border" size={23} color={PRIMARY} />}</View>
          <View style={styles.todayCopy}>
            <Text style={styles.todayEyebrow}>BUGÜN</Text>
            <Text style={styles.todayTitle}>{todayMoodMeta ? todayMoodMeta.label : "Nasıl hissediyorsun?"}</Text>
            <Text style={styles.todayHint} numberOfLines={2}>{todayEntry ? todayEntry.note || "Bugünkü kaydını güncelle." : "Kendine bir an ayır, hislerini not et."}</Text>
          </View>
          <View style={styles.todayAction}><MaterialIcons name={todayEntry ? "edit" : "add"} size={18} color={PRIMARY} /></View>
        </TouchableOpacity>

        <View style={styles.sectionFirst}>
          <Text style={styles.sectionLabel}>BU HAFTA</Text>
          <View style={styles.card}>
            <WeeklyStrip entries={entries} />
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
                  ? "Bugün ilk kaydını yap."
                  : streak === 1
                    ? "İlk adım atıldı, devam et."
                    : streak < 7
                      ? "Güzel gidiyorsun, ritmi bozma."
                      : streak < 30
                        ? "Tam bir hafta ve fazlası. Harikasın."
                        : "Uzun süredir kendinle temas halindesin, bu çok kıymetli."
              }
            />
          </Animated.View>
        </View>

        <View style={[styles.section, styles.sectionCompact]}>
          <Text style={styles.sectionLabel}>DUYGU RENKLERİN</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Son 30 günün ruh hali küresi. Geçmiş ayları görmek için basılı tut."
            style={[styles.card, styles.sphereCard]}
            delayLongPress={450}
            onLongPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
              setShowPastOrbs((prev) => !prev);
            }}
          >
            <TrendSphere entries={entries} />
            <Text style={styles.sphereHint}>Son 30 gün · Geçmiş aylar için basılı tut</Text>
          </Pressable>
        </View>

        {showPastOrbs ? <MonthOrbs entries={entries} /> : null}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>GEÇMİŞ KAYITLAR</Text>
          <HistoryList entries={entries} />
        </View>
      </ScrollView>

      <LogMoodModal
        visible={showModal}
        todayEntry={todayEntry}
        onSave={saveEntry}
        onClose={() => !saving && setShowModal(false)}
        saving={saving}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  todayCard: { marginHorizontal: 16, padding: 18, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: "#E5CCB9", overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12 },
  todayMark: { width: 44, height: 44, borderRadius: 15, backgroundColor: "#FFFFFF90", alignItems: "center", justifyContent: "center" },
  todayCopy: { flex: 1, minWidth: 0 },
  todayEyebrow: { color: "#A17F69", fontSize: 9, fontWeight: "600", letterSpacing: 1.2, marginBottom: 4 },
  todayTitle: { color: "#51392D", fontSize: 17, lineHeight: 24, fontWeight: "600", letterSpacing: -0.3 },
  todayHint: { color: "#9B8170", fontSize: 11, lineHeight: 17, marginTop: 4 },
  todayAction: { width: 30, height: 30, borderRadius: 10, backgroundColor: "#FFFFFF90", alignItems: "center", justifyContent: "center" },
  streakTopRow: { flexDirection: "row", alignItems: "center" },
  sphereCard: { backgroundColor: "#FBF8F4", paddingTop: 2, paddingBottom: 14 },
  sphereHint: { color: "#A08B7B", fontSize: 10, lineHeight: 16, textAlign: "center" },
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 6,
  },
  backButton: { ...HEADER_BUTTON_SHAPE,
    backgroundColor: "#F1F5F9",
    },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingTop: 16 },
  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    marginHorizontal: 16,
    marginBottom: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  summaryMoodBlock: {
    flex: 1,
  },
  summaryEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
    letterSpacing: 1,
    marginBottom: 8,
  },
  summaryMoodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  summaryMoodTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#64748B",
  },
  summaryAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  summaryStatChip: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    paddingVertical: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EEF2F7",
  },
  summaryStatValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  summaryStatLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: "#94A3B8",
    marginTop: 2,
    textTransform: "uppercase",
  },
  card: { backgroundColor: "#FFFFFF", borderRadius: 18, marginHorizontal: 16, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  streakCardOuter: {
    marginHorizontal: 16,
  },
  streakCard: { borderRadius: 18, backgroundColor: "#FAF7F3", overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  streakGradient: { padding: 16, overflow: "hidden" },
  streakGlowCircle: {
    position: "absolute",
    top: -60,
    right: -50,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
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
  streakProgressText: { fontSize: 10, lineHeight: 16, color: "#F3DFD6", textAlign: "right", marginTop: 5 },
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
    fontSize: 10,
    fontWeight: "700",
    color: "#CBD5E1",
  },
  milestoneChipLabelActive: { color: PRIMARY },
  streakCaption: { fontSize: 11, color: "#978478", textAlign: "center", marginTop: 10, lineHeight: 17 },
  section: { marginTop: 22 },
  sectionCompact: { marginTop: 22 },
  sectionFirst: { marginTop: 22 },
  orbEmpty: { paddingHorizontal: 18, fontSize: 13, color: "#94A3B8" },
  orbRow: { gap: 16, paddingHorizontal: 18, paddingVertical: 6 },
  orbItem: { alignItems: "center", width: ORB_SIZE },
  orbWrap: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    shadowColor: "#0B111C",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
  },
  orbMonth: { marginTop: 10, fontSize: 13, fontWeight: "800", color: "#1E293B" },
  orbMood: { marginTop: 1, fontSize: 11, fontWeight: "600", color: "#94A3B8" },
  sectionLabel: { fontSize: 10, fontWeight: "600", color: "#938378", letterSpacing: 1, marginBottom: 10, paddingHorizontal: 18 },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  weekDayCol: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 12 },
  weekDayToday: {
    backgroundColor: `${PRIMARY}0D`,
  },
  weekDayLabel: {
    fontSize: 10,
    color: "#94A3B8",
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
  trendSphere: { width: 210, height: 210, borderRadius: 105, transform: [{scale: 0.8}], overflow: "hidden", backgroundColor: "#0B111C" },
  historyList: { gap: 10, paddingHorizontal: 16 },
  historyCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 16, padding: 13, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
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
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
    marginLeft: "auto",
  },
  historyNote: { fontSize: 12, color: COLORS.textSoft, lineHeight: 19 },
  emptyHistory: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 8,
   ...EMPTY_LAYOUT },
  emptyHistoryTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#334155",
   ...EMPTY_TITLE },
  emptyHistoryText: {
    fontSize: 13,
    color: "#94A3B8",
   ...EMPTY_DESCRIPTION },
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
    color: "#94A3B8",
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
    maxHeight: 160,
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
    fontSize: 9,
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
