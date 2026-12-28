import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import SnakeRefreshControl from "../components/SnakeRefreshControl";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import RoomTagPicker from "../components/RoomTagPicker";
import { useRoomSession } from "../src/context/RoomSessionContext";
import apiClient from "../src/lib/apiClient";
import {
  isSameTagSelection,
  normalizeCategoryLikeItem,
  resolveEditedRoomTags,
  selectionFromTagTitles,
} from "../src/lib/roomTagSelection";

const PRIMARY = "#A34A38";
const BORDER = "#E8E1DB";
const TEXT = "#352C28";
const TEXT_MUTED = "#80736B";
const SURFACE_MUTED = "#F8FAFC";
const PERSON_OPTIONS = [5, 10, 15, 20, 0];
const START_WINDOW_MS = 5 * 60 * 1000;

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

const formatDayTitle = (d) => {
  const today = new Date();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  if (dayKey(d) === dayKey(today)) return "Bugün";
  if (dayKey(d) === dayKey(tomorrow)) return "Yarın";
  try {
    return d.toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" });
  } catch {
    return d.toDateString();
  }
};

const formatTime = (d) => {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
};

const formatFull = (d) => {
  try {
    return d.toLocaleString("tr-TR", {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return d.toString();
  }
};

const fetchList = (path) =>
  apiClient
    .get(path)
    .then((res) => (Array.isArray(res?.data) ? res.data.map(normalizeCategoryLikeItem) : []));

export default function PlannedRoomsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { openActiveRoomSession } = useRoomSession();

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const [editRoom, setEditRoom] = useState(null);
  const [editDate, setEditDate] = useState(new Date());
  const [editLimit, setEditLimit] = useState(10);
  const [editTags, setEditTags] = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [iosPickerVisible, setIosPickerVisible] = useState(false);

  const load = useCallback(async () => {
    try {
      setError("");
      const res = await apiClient.get("/rooms/mine/planned");
      setRooms(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      if (__DEV__ && err?.response?.status === 404) {
        // Gelistirme onizlemesi: backend deploy edilene kadar ornek veri goster.
        const at = (h, m) => {
          const d = new Date();
          d.setHours(d.getHours() + h, m, 0, 0);
          return d.toISOString();
        };
        setRooms([
          { room_id: "demo-1", room_title: "Sınav Kaygısıyla Başa Çıkma", category_title: "Kaygı & Panik", max_participants: 10, reserved_count: 7, scheduled_at: at(2, 0) },
          { room_id: "demo-2", room_title: "Yalnızlık Hissi Üzerine Sohbet", category_title: "Yalnızlık", max_participants: 5, reserved_count: 5, scheduled_at: at(5, 30) },
          { room_id: "demo-3", room_title: "Öfke Yönetimi Atölyesi", category_title: "Öfke Yönetimi", max_participants: 0, reserved_count: 3, scheduled_at: at(28, 0) },
        ]);
        setError("");
      } else {
        setError(
          err?.response?.status === 404
            ? "Bu özellik henüz sunucuda aktif değil."
            : err?.response?.data?.message || "Planlı odalar yüklenemedi."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const sections = useMemo(() => {
    const groups = [];
    rooms.forEach((room) => {
      const d = room?.scheduled_at ? new Date(room.scheduled_at) : null;
      if (!d || Number.isNaN(d.getTime())) return;
      const key = dayKey(d);
      let group = groups.find((g) => g.key === key);
      if (!group) {
        group = { key, title: formatDayTitle(d), items: [] };
        groups.push(group);
      }
      group.items.push({ ...room, _date: d });
    });
    return groups;
  }, [rooms]);

  const flatData = useMemo(() => {
    const out = [];
    sections.forEach((g) => {
      out.push({ type: "header", key: `h-${g.key}`, title: g.title });
      g.items.forEach((room) => out.push({ type: "room", key: `r-${room.room_id}`, room }));
    });
    return out;
  }, [sections]);

  const startRoom = async (room) => {
    setBusyId(room.room_id);
    try {
      await apiClient.post(`/rooms/${room.room_id}/host-start`);
      const raw = await AsyncStorage.getItem("user");
      const user = raw ? JSON.parse(raw) : {};
      await openActiveRoomSession({
        roomId: room.room_id,
        roomTitle: room.room_title,
        minimized: false,
        params: {
          username: user?.username || user?.name || "Psikolog",
          isAdmin: 1,
          isAnonim: 0,
          roomId: room.room_id,
          profileImage: user?.profile_image || user?.avatar_url || "",
        },
      }, "index");
      router.replace("/");
    } catch (err) {
      Alert.alert("Hata", err?.response?.data?.message || "Oda başlatılamadı.");
    } finally {
      setBusyId("");
    }
  };

  const cancelRoom = (room) => {
    const reserved = Number(room?.reserved_count || 0);
    Alert.alert(
      "Planlı odayı iptal et",
      reserved > 0
        ? `"${room.room_title}" iptal edilecek ve yer ayırtan ${reserved} kişiye bildirim gidecek.`
        : `"${room.room_title}" iptal edilecek.`,
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "İptal Et",
          style: "destructive",
          onPress: async () => {
            setBusyId(room.room_id);
            try {
              await apiClient.post(`/rooms/${room.room_id}/cancel-planned`);
              setRooms((prev) => prev.filter((r) => r.room_id !== room.room_id));
            } catch (err) {
              Alert.alert("Hata", err?.response?.data?.message || "Oda iptal edilemedi.");
            } finally {
              setBusyId("");
            }
          },
        },
      ]
    );
  };

  const openEdit = (room) => {
    setEditRoom(room);
    setEditDate(new Date(room.scheduled_at));
    const cap = Number(room.max_participants || 0);
    setEditLimit(PERSON_OPTIONS.includes(cap) ? cap : cap > 0 ? cap : 0);
    setEditTags(selectionFromTagTitles(room.tags));
  };

  const pickEditDate = () => {
    if (Platform.OS === "ios") {
      setIosPickerVisible(true);
      return;
    }
    DateTimePickerAndroid.open({
      value: editDate,
      mode: "date",
      minimumDate: new Date(),
      onChange: (event, pickedDate) => {
        if (event?.type !== "set" || !pickedDate) return;
        DateTimePickerAndroid.open({
          value: pickedDate,
          mode: "time",
          is24Hour: true,
          onChange: (timeEvent, pickedTime) => {
            if (timeEvent?.type !== "set" || !pickedTime) return;
            const next = new Date(pickedDate);
            next.setHours(pickedTime.getHours(), pickedTime.getMinutes(), 0, 0);
            setEditDate(next);
          },
        });
      },
    });
  };

  const saveEdit = async () => {
    if (!editRoom) return;
    const originalTime = new Date(editRoom.scheduled_at).getTime();
    const timeChanged = Math.abs(editDate.getTime() - originalTime) > 1000;
    if (timeChanged && editDate.getTime() < Date.now() + 15 * 60 * 1000) {
      Alert.alert("Uyarı", "Başlangıç saati en az 15 dakika sonrası olmalı.");
      return;
    }
    setEditSaving(true);
    try {
      let tagFields = {};
      if (!isSameTagSelection(editTags, selectionFromTagTitles(editRoom.tags))) {
        const [categories, roomTags] = await Promise.all([
          fetchList("/room-categories"),
          fetchList("/room-tags"),
        ]);
        tagFields = resolveEditedRoomTags(editRoom, editTags, categories, roomTags);
        if (!tagFields) {
          Alert.alert("Hata", "Etiketler yüklenemedi. Biraz sonra tekrar dene.");
          return;
        }
      }
      await apiClient.put(`/rooms/${editRoom.room_id}`, {
        ...(timeChanged ? { scheduled_at: editDate.toISOString() } : {}),
        max_participants: editLimit === 0 ? null : editLimit,
        ...tagFields,
      });
      setEditRoom(null);
      setLoading(true);
      await load();
    } catch (err) {
      const data = err?.response?.data;
      Alert.alert(
        "Hata",
        data?.message ||
          (data?.errors ? Object.values(data.errors).flat().join("\n") : "Oda güncellenemedi.")
      );
    } finally {
      setEditSaving(false);
    }
  };

  const renderItem = ({ item }) => {
    if (item.type === "header") {
      return <Text style={styles.dayTitle}>{item.title}</Text>;
    }

    const room = item.room;
    const cap = Number(room.max_participants || 0);
    const reserved = Number(room.reserved_count || 0);
    const canStart = room._date.getTime() - now <= START_WINDOW_MS;
    const busy = busyId === room.room_id;
    const opened = !!room.join_window_opened_at;

    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.timeBadge}>
            <Text style={styles.timeText}>{formatTime(room._date)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.roomTitle} numberOfLines={2}>
              {room.room_title}
            </Text>
            {room.category_title ? (
              <Text style={styles.roomMeta} numberOfLines={1}>
                {room.category_title}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.seatRow}>
          <Ionicons name="people-outline" size={16} color={PRIMARY} />
          <Text style={styles.seatText}>
            {cap > 0 ? `${reserved} / ${cap} yer ayrıldı` : `${reserved} yer ayrıldı · sınırsız`}
          </Text>
          {cap > 0 && reserved >= cap ? <Text style={styles.fullBadge}>Dolu</Text> : null}
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionGhost]}
            disabled={busy || opened}
            onPress={() => openEdit(room)}
          >
            <Ionicons name="create-outline" size={16} color={opened ? "#CBD5E1" : TEXT} />
            <Text style={[styles.actionText, opened && { color: "#CBD5E1" }]}>Düzenle</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionGhost]}
            disabled={busy}
            onPress={() => cancelRoom(room)}
          >
            <Ionicons name="close-circle-outline" size={16} color="#EF4444" />
            <Text style={[styles.actionText, { color: "#EF4444" }]}>İptal</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionPrimary, !canStart && styles.actionDisabled]}
            disabled={busy || !canStart}
            onPress={() => startRoom(room)}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Ionicons name="play" size={14} color="#fff" />
                <Text style={[styles.actionText, { color: "#fff" }]}>Başlat</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
        {!canStart ? (
          <Text style={styles.startHint}>Başlat, saatten 5 dakika önce aktif olur.</Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <AppHeader
        title="Planlı Odalarım"
        subtitle="Önceden planla, yer ayırtanları gör"
        showBack
        onBackPress={() => router.back()}
        centerTitle={false}
        backgroundColor="#FFFFFF"
      />

      {loading ? (
        <View style={styles.center}>
          <SnakeLoader />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={36} color="#94A3B8" />
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => {
              setLoading(true);
              load();
            }}
          >
            <Text style={styles.retryText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
          data={flatData}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 0, paddingBottom: insets.bottom + 100 }}
          refreshControl={
            <SnakeRefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={PRIMARY}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Ionicons name="calendar-outline" size={40} color="#94A3B8" />
              <Text style={styles.emptyText}>Henüz planlı odan yok.</Text>
            </View>
          }
        />
      )}

      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 20 }]}
        onPress={() => router.push("/rooms/create")}
      >
        <Ionicons name="add" size={22} color="#fff" />
        <Text style={styles.fabText}>Yeni Oda Planla</Text>
      </TouchableOpacity>

      <Modal
        visible={!!editRoom}
        transparent
        animationType="slide"
        onRequestClose={() => setEditRoom(null)}
      >
        <View style={styles.overlay}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Düzenlemeyi kapat"
            style={StyleSheet.absoluteFill}
            onPress={() => setEditRoom(null)}
          />
          <View style={[styles.sheet, styles.editSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Planı Düzenle</Text>
            <Text style={styles.sheetSub} numberOfLines={1}>
              {editRoom?.room_title}
            </Text>

            <ScrollView bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Başlangıç Zamanı</Text>
              <TouchableOpacity style={styles.dateBtn} onPress={pickEditDate}>
                <Ionicons name="calendar" size={18} color={PRIMARY} />
                <Text style={styles.dateBtnText}>{formatFull(editDate)}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Maksimum Kişi</Text>
              <View style={styles.personRow}>
                {PERSON_OPTIONS.map((count) => {
                  const selected = count === editLimit;
                  return (
                    <TouchableOpacity
                      key={String(count)}
                      style={[styles.personBtn, selected && styles.personBtnActive]}
                      onPress={() => setEditLimit(count)}
                    >
                      {count === 0 ? (
                        <Ionicons name="infinite-outline" size={18} color={selected ? "#fff" : "#94A3B8"} />
                      ) : (
                        <Text style={[styles.personText, selected && { color: "#fff" }]}>{count}</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
              {Number(editRoom?.reserved_count || 0) > 0 ? (
                <Text style={styles.sheetHint}>
                  Saati değiştirirsen yer ayırtan {editRoom.reserved_count} kişiye bildirim gider.
                </Text>
              ) : null}

              <Text style={styles.label}>Etiketler</Text>
              <RoomTagPicker selection={editTags} onChange={setEditTags} />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveBtn, editSaving && { opacity: 0.6 }]}
              disabled={editSaving}
              onPress={saveEdit}
            >
              {editSaving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveText}>Kaydet</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {Platform.OS === "ios" ? (
        <Modal
          visible={iosPickerVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setIosPickerVisible(false)}
        >
          <Pressable style={styles.overlay} onPress={() => setIosPickerVisible(false)}>
            <Pressable
              style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
              onPress={() => {}}
            >
              <View style={styles.handle} />
              <Text style={styles.sheetTitle}>Başlangıç Zamanı</Text>
              <DateTimePicker
                value={editDate}
                mode="datetime"
                locale="tr-TR"
                display="spinner"
                minimumDate={new Date()}
                onChange={(_, d) => d && setEditDate(d)}
                themeVariant="light"
                textColor="#111827"
                accentColor={PRIMARY}
              />
              <TouchableOpacity style={styles.saveBtn} onPress={() => setIosPickerVisible(false)}>
                <Text style={styles.saveText}>Tamam</Text>
              </TouchableOpacity>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  center: { alignItems: "center", justifyContent: "center", paddingVertical: 64, paddingHorizontal: 24, gap: 12 },
  emptyText: { fontSize: 14, color: TEXT_MUTED, textAlign: "center" , ...EMPTY_DESCRIPTION },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, backgroundColor: PRIMARY },
  retryText: { color: "#fff", fontWeight: "700" },
  dayTitle: { fontSize: 13, fontWeight: "600", color: TEXT_MUTED, marginTop: 20, marginBottom: 12, textTransform: "capitalize" },
  card: { padding: 18, borderRadius: 20, borderWidth: 1, borderColor: BORDER, backgroundColor: "#FFFCFA", marginBottom: 12 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  timeBadge: { minWidth: 62, paddingHorizontal: 10, paddingVertical: 12, borderRadius: 13, backgroundColor: "#F3E5DB" },
  timeText: { fontSize: 15, fontWeight: "800", color: PRIMARY },
  roomTitle: { fontSize: 16, lineHeight: 23, fontWeight: "600", color: TEXT },
  roomMeta: { fontSize: 12, color: TEXT_MUTED, marginTop: 2 },
  seatRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  seatText: { fontSize: 13, color: TEXT, fontWeight: "600" },
  fullBadge: { fontSize: 11, fontWeight: "800", color: "#fff", backgroundColor: "#EF4444", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, overflow: "hidden" },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: BORDER },
  actionBtn: { flex: 1, minWidth: 80, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 12 },
  actionGhost: { borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE_MUTED },
  actionPrimary: { backgroundColor: PRIMARY },
  actionDisabled: { opacity: 0.4 },
  actionText: { fontSize: 13, fontWeight: "700", color: TEXT },
  startHint: { fontSize: 11, color: TEXT_MUTED, marginTop: 8, textAlign: "center" },
  fab: {
    position: "absolute",
    right: 16,
    left: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: PRIMARY,
  },
  fabText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  editSheet: { maxHeight: "88%" },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#E2E8F0", marginBottom: 14 },
  sheetTitle: { fontSize: 17, fontWeight: "800", color: TEXT },
  sheetSub: { fontSize: 13, color: TEXT_MUTED, marginTop: 2, marginBottom: 6 },
  sheetHint: { fontSize: 12, color: TEXT_MUTED, marginTop: 10 },
  label: { fontSize: 13, fontWeight: "700", color: TEXT, marginTop: 14, marginBottom: 8 },
  dateBtn: { flexDirection: "row", alignItems: "center", gap: 10, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: BORDER },
  dateBtnText: { fontSize: 14, fontWeight: "600", color: TEXT },
  personRow: { flexDirection: "row", gap: 8 },
  personBtn: { flex: 1, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 12, borderWidth: 1, borderColor: BORDER, backgroundColor: SURFACE_MUTED },
  personBtnActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  personText: { fontSize: 15, fontWeight: "700", color: "#94A3B8" },
  saveBtn: { marginTop: 18, alignItems: "center", justifyContent: "center", paddingVertical: 14, borderRadius: 14, backgroundColor: PRIMARY },
  saveText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
