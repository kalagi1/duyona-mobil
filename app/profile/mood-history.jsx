import { formFieldStyle } from "../src/theme/formInput";
import AppHeader from "../components/AppHeader";
import HealthConsentGate from "../components/HealthConsentGate";
import { COLORS } from "../src/theme/colors";
import { FEED } from "../src/theme/feed";
import { EMPTY_LAYOUT, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import ExpertReferralModal from "../components/ExpertReferralModal";
import MoodPicker from "../components/mood/MoodPicker";
import MoodSphere, { MonthSphere, MoodSwatch } from "../components/mood/MoodVisuals";
import { MaterialIcons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Animated, Easing, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import apiClient from "../src/lib/apiClient";
import { Alert } from "../src/lib/feedback/store";
import { MOOD_MAP, MOODS, PICK_ORDER, PICK_START, countMoods, recentMoods, streakText } from "../src/lib/moods";
import { fetchCurrentUser, openOrCreateConversation } from "../src/services/directMessages";

const PRIMARY = COLORS.primary;
const BG = "#FCFAF8";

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

// Sayfanin ust kismi secili duygunun tonunu alir. position verilirse kaydirmayi izler.
function PageTint({ mood, position }) {
  const tints = position
    ? PICK_ORDER.map((item, i) => ({ item, opacity: position.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" }) }))
    : [{ item: mood, opacity: 1 }];
  return (
    <View pointerEvents="none" style={styles.tint}>
      {tints.map(({ item, opacity }) => (
        <Animated.View key={item.key} style={[StyleSheet.absoluteFill, { opacity }]}>
          <LinearGradient colors={[`${item.light}A6`, `${item.light}00`]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ))}
    </View>
  );
}

function SectionTitle({ title, hint }) {
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.sectionTitle} accessibilityRole="header">{title}</Text>
      {hint ? <Text style={styles.sectionHint} numberOfLines={1}>{hint}</Text> : null}
    </View>
  );
}

// Bugunku kayit: kure, duygu, not ve duyguya uygun kisa cevap.
function TodayMood({ entry, past, onEdit, onOpen, onRooms, onExpert }) {
  const mood = MOOD_MAP[entry.moodKey];
  return (
    <View style={styles.today}>
      <View style={styles.todaySphere}><MoodSphere layers={[{ mood, opacity: 1 }]} past={past} /></View>
      <Text style={styles.todayTitle} accessibilityLabel={`Bugün: ${mood.label}`}>{mood.label}</Text>
      {entry.note ? (
        <TouchableOpacity activeOpacity={0.7} onPress={() => onOpen(entry)} accessibilityRole="button" accessibilityLabel={`Bugünkü notun: ${entry.note}`}>
          <Text style={styles.todayNote} numberOfLines={3}>{entry.note}</Text>
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity activeOpacity={0.7} onPress={onEdit} hitSlop={8} accessibilityRole="button" accessibilityLabel="Bugünkü ruh hali kaydını güncelle" style={styles.todayEdit}>
        <Text style={styles.todayEditText}>Düzenle</Text>
      </TouchableOpacity>
      <View style={styles.reply}>
        <Text style={styles.replyText}>{mood.reply}</Text>
        {mood.support ? (
          <>
            <View style={styles.replyButtons}>
              <TouchableOpacity activeOpacity={0.85} onPress={onRooms} accessibilityRole="button" style={[styles.replyButton, styles.replyButtonMain]}>
                <Text style={[styles.replyButtonText, { color: "#FFFFFF" }]}>Sohbetlere bak</Text>
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={0.85} onPress={onExpert} accessibilityRole="button" style={styles.replyButton}>
                <Text style={styles.replyButtonText}>Uzmana yaz</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.replyUrgent}>Acil durumda 112&apos;yi ara.</Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

function LastDays({ entries, onSelect }) {
  const today = new Date();
  const entryMap = new Map(entries.map((entry) => [entry.date, entry]));

  return (
    <View style={styles.daysRow}>
      {Array.from({ length: 7 }, (_, index) => {
        const date = addDays(today, index - 6);
        const entry = entryMap.get(dateStr(date));
        const isToday = index === 6;
        const Day = entry ? TouchableOpacity : View;
        const dayName = `${date.getDate()} ${MONTH_NAMES[date.getMonth()]}`;
        const dayProps = entry
          ? { activeOpacity: 0.7, onPress: () => onSelect(entry), accessibilityRole: "button", accessibilityLabel: `${dayName}, ${MOOD_MAP[entry.moodKey].label}. Kaydı aç.` }
          : { accessible: true, accessibilityLabel: `${dayName}, kayıt yok` };
        return (
          <Day key={dateStr(date)} {...dayProps} style={styles.day}>
            {entry ? <MoodSwatch mood={MOOD_MAP[entry.moodKey]} style={styles.dayCard} /> : <View style={[styles.dayCard, styles.dayEmpty, isToday && styles.dayEmptyToday]} />}
            <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]} numberOfLines={1} maxFontSizeMultiplier={1.1}>{isToday ? "Bugün" : DAY_LABELS[(date.getDay() + 6) % 7]}</Text>
          </Day>
        );
      })}
    </View>
  );
}

// Icinde bulunulan ayin dagilimi: tek serit ve hangi duygudan kac gun oldugu.
function MonthMix({ entries }) {
  const now = new Date();
  const counts = countMoods(entries.filter((entry) => entry.date.startsWith(dateStr(now).slice(0, 7))));
  if (!counts.length) return null;
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  const tie = counts.length > 1 && counts[0].count === counts[1].count;
  const hint = total < 3 ? `${total} kayıt` : tie ? "Karışık bir ay" : `En çok ${counts[0].mood.lower} hissettin`;
  return (
    <View style={styles.section}>
      <SectionTitle title={MONTH_NAMES[now.getMonth()]} hint={hint} />
      <View style={styles.mixBar}>{counts.map(({ mood, count }) => <View key={mood.key} style={{ flex: count, backgroundColor: mood.color }} />)}</View>
      <View style={styles.mixLegend}>
        {counts.map(({ mood, count }) => (
          <View key={mood.key} style={styles.mixItem} accessible accessibilityLabel={`${mood.label}, ${count} gün`}>
            <View style={[styles.mixKey, { backgroundColor: mood.color }]} />
            <Text style={styles.mixText}>{mood.label} {count}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ORB_SIZE = 68;

// Bir ayin kuresi: o ayin duygularindan hareketsiz, kucuk kure.
function MonthOrb({ monthKey, monthEntries, onPress }) {
  const counts = useMemo(() => countMoods(monthEntries), [monthEntries]);
  const [year, month] = monthKey.split("-").map(Number);
  const tie = counts.length > 1 && counts[0].count === counts[1].count;
  const main = counts[0].mood;

  return (
    <TouchableOpacity
      style={styles.orbItem}
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${MONTH_NAMES[month - 1]} ${year}, ${monthEntries.length} kayıt, ${tie ? "karışık" : `çoğunlukla ${main.label}`}. Girişleri görmek için dokun.`}
    >
      <MonthSphere moods={counts.map(({ mood }) => mood)} size={ORB_SIZE} />
      <Text style={styles.orbMonth} numberOfLines={1}>
        {MONTH_NAMES[month - 1]}
        {year !== new Date().getFullYear() ? ` ${year}` : ""}
      </Text>
      <Text style={styles.orbCount} numberOfLines={1}>{monthEntries.length} kayıt</Text>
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
                  <MoodSwatch mood={meta} style={styles.historySwatch} />
                  <View style={styles.historyBody}>
                    <View style={styles.historyTopRow}>
                      <Text style={styles.historyMoodLabel}>{meta.label}</Text>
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
            <MonthSphere moods={PICK_ORDER.slice(2)} size={64} />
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
      <Animated.View style={[styles.section, { opacity: fade }]}>
        <SectionTitle title="Aylık kürelerin" />
        <Text style={styles.orbEmpty}>
          {loadFailed ? "Kayıtların şu an yüklenemedi." : "İlk kaydını yapınca ayın küresi burada saklanır."}
        </Text>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[styles.section, { opacity: fade }]}>
      <SectionTitle title="Aylık kürelerin" hint="Açmak için dokun" />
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
          <MoodSwatch mood={moodMeta} style={styles.detailSwatch} />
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

// Yeni kayitta duygu kureden secilmis gelir (pickedMoodKey); duzenlerken kelimelerden degistirilir.
function LogMoodModal({ visible, todayEntry, pickedMoodKey = null, onSave, onClose, saving, error }) {
  const insets = useSafeAreaInsets();
  const [selectedMoodKey, setSelectedMoodKey] = useState(todayEntry?.moodKey || pickedMoodKey);
  const [note, setNote] = useState(todayEntry?.note || "");
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(500)).current;

  useEffect(() => {
    setSelectedMoodKey(todayEntry?.moodKey || pickedMoodKey);
    setNote(todayEntry?.note || "");
  }, [pickedMoodKey, todayEntry, visible]);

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
  const picked = !todayEntry && pickedMoodKey ? MOOD_MAP[pickedMoodKey] : null;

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
              {picked ? (
                <View style={styles.pickedRow}>
                  <MoodSwatch mood={picked} style={styles.pickedSwatch} />
                  <View style={styles.pickedBody}>
                    <Text style={styles.pickedTitle}>{picked.label}</Text>
                    <Text style={styles.pickedHint}>Biraz anlatmak ister misin?</Text>
                  </View>
                </View>
              ) : (
                <>
                  <Text style={styles.modalTitle}>{todayEntry ? "Bugünü güncelle" : "Bugün nasılsın?"}</Text>
                  <View style={styles.modalMoodGrid}>
                    {MOODS.map((mood) => {
                      const selected = selectedMoodKey === mood.key;
                      return (
                        <TouchableOpacity
                          key={mood.key}
                          style={[styles.modalMoodButton, selected && { borderColor: mood.deep, backgroundColor: `${mood.light}99` }]}
                          onPress={() => setSelectedMoodKey(mood.key)}
                          activeOpacity={0.82}
                          accessibilityRole="button"
                          accessibilityLabel={`${mood.label}. ${mood.desc}`}
                          accessibilityState={{ selected }}
                        >
                          <Text style={[styles.modalMoodLabel, selected && styles.modalMoodLabelOn]}>{mood.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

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
              <Text style={styles.safetyNote}>Zor bir gün mü? Uzmanlarımıza yazabilirsin · Acil durumda 112&apos;yi ara.</Text>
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
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth, FEED.maxWidth);
  const [scrollX] = useState(() => new Animated.Value(PICK_START * width));
  const position = useMemo(() => Animated.divide(scrollX, width), [scrollX, width]);
  const [entries, setEntries] = useState([]);
  const [consent, setConsent] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [savedToast, setSavedToast] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [pickedMoodKey, setPickedMoodKey] = useState(null);
  const [expertsOpen, setExpertsOpen] = useState(false);
  const [me, setMe] = useState(null);
  const openingChat = useRef(false);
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
    } catch {
      // Kayıtlar yüklenemediyse eldeki veriyi silme; kullanıcıya haber ver.
      setLoadError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const streak = calcStreak(entries);
  const todayEntry = entries.find((entry) => entry.date === todayStr()) || null;
  const past = useMemo(() => recentMoods(entries, todayStr()), [entries]);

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

  const openLog = useCallback((moodKey = null) => {
    setPickedMoodKey(moodKey);
    setSaveError(null);
    setShowModal(true);
  }, []);

  const openExperts = useCallback(() => {
    setExpertsOpen(true);
    fetchCurrentUser().then(setMe).catch(() => {});
  }, []);

  const writeToExpert = useCallback(async (expert) => {
    if (openingChat.current) return;
    openingChat.current = true;
    try {
      const user = me || (await fetchCurrentUser());
      const conversation = await openOrCreateConversation({ myUserId: user?.id, targetUser: expert });
      setExpertsOpen(false);
      router.push({
        pathname: "/messages/chat",
        params: {
          conversationId: String(conversation?.id || ""),
          targetUserId: String(expert.id),
          targetName: String(expert.name || "Uzman"),
          targetAvatar: String(expert.avatar_url || expert.profile_image || ""),
          myUserId: String(user?.id || ""),
          targetOnline: expert.is_online ? "1" : "0",
        },
      });
    } catch (error) {
      Alert.alert("Sohbet açılamadı", error?.response?.data?.message || "Lütfen tekrar dene.");
    } finally {
      openingChat.current = false;
    }
  }, [me]);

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
      <PageTint mood={todayEntry ? MOOD_MAP[todayEntry.moodKey] : null} position={todayEntry ? null : position} />
      <AppHeader title="Ruh Hali" variant="standard" transparent showBack onBackPress={() => router.back()} />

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

        {todayEntry ? (
          <TodayMood entry={todayEntry} past={past} onEdit={() => openLog()} onOpen={setSelectedEntry} onRooms={() => router.push("/rooms")} onExpert={openExperts} />
        ) : (
          <MoodPicker width={width} scrollX={scrollX} past={past} onContinue={openLog} />
        )}

        <View style={styles.section}>
          <SectionTitle title="Son 7 gün" hint={streakText(streak, Boolean(todayEntry), entries.length)} />
          <LastDays entries={entries} onSelect={setSelectedEntry} />
        </View>

        <MonthMix entries={entries} />

        <MonthOrbs entries={entries} loadFailed={loadError} onDelete={deleteEntry} />

      </ScrollView>

      <LogMoodModal
        visible={showModal}
        todayEntry={todayEntry}
        pickedMoodKey={pickedMoodKey}
        onSave={saveEntry}
        onClose={() => !saving && setShowModal(false)}
        saving={saving}
        error={saveError}
      />
      <ExpertReferralModal
        visible={expertsOpen}
        onClose={() => setExpertsOpen(false)}
        title="Uzmana yaz"
        intro="Yazmak istediğin uzmanı seç, sohbetiniz açılsın."
        excludeId={me?.id}
        onSelect={writeToExpert}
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
  tint: { position: "absolute", top: 0, left: 0, right: 0, height: 440 },
  today: { alignItems: "center", paddingHorizontal: 24 },
  todaySphere: { height: 228 },
  todayTitle: { fontSize: 27, lineHeight: 34, fontWeight: "500", letterSpacing: -0.4, color: "#33251F", textAlign: "center" },
  todayNote: { fontSize: 15, lineHeight: 21, color: "#6A574D", textAlign: "center", marginTop: 4 },
  todayEdit: { minHeight: 36, paddingHorizontal: 12, justifyContent: "center" },
  todayEditText: { fontSize: 14, fontWeight: "600", color: PRIMARY },
  reply: { alignSelf: "stretch", marginTop: 8, paddingTop: 18, borderTopWidth: 1, borderTopColor: "#33251F14" },
  replyText: { fontSize: 15, lineHeight: 22, color: "#4A3930", textAlign: "center" },
  replyButtons: { flexDirection: "row", gap: 10, marginTop: 15 },
  replyButton: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: "#A34A3859", alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  replyButtonMain: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  replyButtonText: { fontSize: 14, fontWeight: "600", color: "#8E3D2D", textAlign: "center" },
  replyUrgent: { fontSize: 12, lineHeight: 17, color: "#75635A", textAlign: "center", marginTop: 11 },
  section: { marginTop: 26 },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12, paddingHorizontal: 24, marginBottom: 12 },
  sectionTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: "#33251F" },
  sectionHint: { flexShrink: 1, fontSize: 13, lineHeight: 18, color: "#75635A" },
  daysRow: { flexDirection: "row", gap: 8, paddingHorizontal: 24 },
  day: { flex: 1, alignItems: "center" },
  dayCard: { alignSelf: "stretch", height: 58, borderRadius: 12 },
  dayEmpty: { borderWidth: 1, borderColor: "#E3D9D1" },
  dayEmptyToday: { borderStyle: "dashed", borderColor: PRIMARY },
  dayLabel: { fontSize: 12, lineHeight: 16, color: "#75635A", marginTop: 7 },
  dayLabelToday: { color: "#33251F", fontWeight: "600" },
  mixBar: { flexDirection: "row", gap: 2, height: 6, borderRadius: 3, overflow: "hidden", marginHorizontal: 24 },
  mixLegend: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6, paddingHorizontal: 24, marginTop: 11 },
  mixItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  mixKey: { width: 10, height: 10, borderRadius: 3 },
  mixText: { fontSize: 13, lineHeight: 18, color: "#5F4E45" },
  safe: {
    flex: 1,
    backgroundColor: BG,
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { width: "100%", maxWidth: FEED.maxWidth, alignSelf: "center", paddingTop: 8 },
  orbEmpty: { paddingHorizontal: 24, fontSize: 13, lineHeight: 19, color: "#75635A" },
  orbRow: { gap: 18, paddingHorizontal: 24 },
  orbItem: { alignItems: "center", minWidth: ORB_SIZE },
  orbMonth: { marginTop: 9, fontSize: 13, lineHeight: 18, fontWeight: "500", color: "#33251F" },
  orbCount: { fontSize: 12, lineHeight: 16, color: "#75635A" },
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
  monthSheet: { width: "100%", maxWidth: 560, maxHeight: "80%", alignSelf: "center", backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  monthTitle: { fontSize: 18, fontWeight: "700", color: "#382C27", textAlign: "center" },
  monthSub: { fontSize: 12, color: "#A08B7B", textAlign: "center", marginTop: 2, marginBottom: 14 },
  monthEntry: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: "#FBF8F4", borderRadius: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, borderColor: "#EAE3DD" },
  monthNoNote: { fontSize: 12, color: "#CBD5E1" },
  monthClose: { alignSelf: "stretch", minHeight: 50, marginTop: 14, backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 24, alignItems: "center", justifyContent: "center" },
  historySwatch: { width: 40, height: 40, flexShrink: 0 },
  historyBody: {
    flex: 1,
  },
  historyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  historyMoodLabel: { fontWeight: "600", fontSize: 13, color: "#51392D" },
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
  detailSwatch: { width: 72, height: 56, borderRadius: 16, marginBottom: 12 },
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
  modalMoodButton: { width: "30%", minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, borderColor: "#E3D9D1", backgroundColor: "#FFFFFF" },
  modalMoodLabel: { fontSize: 14, color: "#4A3930", textAlign: "center" },
  modalMoodLabelOn: { color: "#33251F", fontWeight: "600" },
  pickedRow: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 16 },
  pickedSwatch: { width: 48, height: 48, borderRadius: 14 },
  pickedBody: { flex: 1 },
  pickedTitle: { fontSize: 18, lineHeight: 24, fontWeight: "600", color: "#33251F" },
  pickedHint: { fontSize: 14, lineHeight: 20, color: "#6A574D" },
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
