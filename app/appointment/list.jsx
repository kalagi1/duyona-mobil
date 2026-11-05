import { EMPTY_LAYOUT } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppAlert from "../components/AppAlert";
import AppButton from "../components/AppButton";
import { EmptyState } from "../profile/_settingsShared";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";
import {
  getAppointmentDate,
  getAppointmentJoinState,
  getAppointmentStart,
  getAppointmentTime,
} from "../src/lib/appointmentDateTime";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const CARD_BG = "#FFFFFF";

const getAvatarUrl = (raw) => {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
};

const getPersonName = (person) =>
  person?.name ||
  person?.full_name ||
  person?.username ||
  person?.user?.name ||
  person?.user?.full_name ||
  person?.user?.username ||
  "Kullanıcı";

const getPersonAvatarRaw = (person) => {
  const nested = person?.user || person?.owner || null;
  return (
    person?.profile_image ||
    person?.avatar_url ||
    person?.profile_photo ||
    person?.profile_photo_url ||
    person?.profileImage ||
    person?.profilePhoto ||
    person?.avatarUrl ||
    person?.photo_url ||
    person?.image_url ||
    person?.image ||
    nested?.profile_image ||
    nested?.avatar_url ||
    nested?.profile_photo ||
    nested?.profile_photo_url ||
    nested?.profileImage ||
    nested?.profilePhoto ||
    nested?.avatarUrl ||
    nested?.photo_url ||
    nested?.image_url ||
    nested?.image ||
    null
  );
};

const isAppointmentCompleted = (item) =>
  Boolean(
    item?.completed_at ||
      item?.completed_by_client_at ||
      item?.completed_by_client_confirmed_at ||
      item?.completed_by_psychologist_at ||
      String(item?.status || "").toLowerCase() === "completed" ||
      String(item?.status || "").toLowerCase() === "done"
  );

function formatDate(date, time) {
  const d = new Date(`${date}T${time}`);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "long", year: "numeric" });
}

function formatTime(time) {
  const [hour, minute] = String(time || "").split(":");
  return `${String(hour || "00").padStart(2, "0")}:${String(minute || "00").padStart(2, "0")}`;
}

function getInitials(name) {
  return String(name || "Kullanıcı")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toLocaleUpperCase("tr-TR");
}

export default function AppointmentListScreen() {
  const params = useLocalSearchParams();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [role, setRole] = useState("user");
  const [activeTab, setActiveTab] = useState("aktif");
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });
  const returnTo = typeof params?.returnTo === "string" ? params.returnTo : null;

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const handleBack = () => {
    if (returnTo) {
      router.replace(returnTo);
      return;
    }
    router.back();
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem("user");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.role) setRole(parsed.role);
      }
      const { data } = await apiClient.get("/appointments/my");
      setAppointments(Array.isArray(data) ? data : []);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Randevular alınamadı.");
      setAppointments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const filtered = useMemo(() => {
    const now = new Date();
    return appointments
      .filter((item) => {
        if (item?.status === "cancelled") return false;
        const isCompleted = isAppointmentCompleted(item);
        const start = getAppointmentStart(item);
        if (!start) return activeTab !== "aktif";
        const diffMinutes = Math.floor((start.getTime() - now.getTime()) / 60000);
        if (activeTab === "aktif") return !isCompleted && diffMinutes >= -30;
        return isCompleted || diffMinutes < -30;
      })
      .sort((a, b) => {
        const aTime = getAppointmentStart(a)?.getTime?.() || 0;
        const bTime = getAppointmentStart(b)?.getTime?.() || 0;
        return bTime - aTime;
      });
  }, [appointments, activeTab]);

  const tabCounts = useMemo(() => {
    const now = new Date();
    const counts = { aktif: 0, gecmis: 0 };
    appointments.forEach((item) => {
      if (item?.status === "cancelled") return;
      const isCompleted = isAppointmentCompleted(item);
      const start = getAppointmentStart(item);
      if (!start) return;
      const diffMinutes = Math.floor((start.getTime() - now.getTime()) / 60000);
      if (!isCompleted && diffMinutes >= -30) {
        counts.aktif += 1;
      } else {
        counts.gecmis += 1;
      }
    });
    return counts;
  }, [appointments]);

  const renderSkeletonCard = (key) => (
    <View key={key} style={styles.card}>
      <View style={styles.cardInner}>
        <View style={styles.personRow}>
          <View style={[styles.avatarShell, styles.skeletonBlock]} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[styles.skeletonBlock, styles.skeletonLabel]} />
            <View style={[styles.skeletonBlock, styles.skeletonTitle]} />
            <View style={[styles.skeletonBlock, styles.skeletonSubtitle]} />
          </View>
          <View style={[styles.skeletonBlock, styles.skeletonStatus]} />
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.metaBox, styles.skeletonMetaBox]}>
            <View style={[styles.skeletonBlock, styles.skeletonMetaLine]} />
          </View>
          <View style={[styles.metaBox, styles.skeletonMetaBox]}>
            <View style={[styles.skeletonBlock, styles.skeletonMetaLine]} />
          </View>
        </View>

        <View style={styles.buttonRow}>
          <View style={[styles.skeletonBlock, styles.skeletonButton]} />
          <View style={[styles.skeletonBlock, styles.skeletonButton]} />
        </View>
      </View>
    </View>
  );

  const renderItem = ({ item }) => {
    const other =
      role === "psychologist"
        ? item?.client || item?.client_details
        : item?.psychologist || item?.psychologist_details;
    const name = getPersonName(other);
    const avatarUrl = getAvatarUrl(getPersonAvatarRaw(other));
    const isActive = activeTab === "aktif";
    const joinState = getAppointmentJoinState(item);
    const isJoinable = isActive && joinState.canJoin;
    const isRated = Boolean(item?.completed_by_client_at || item?.rating);
    const appointmentDate = getAppointmentDate(item);
    const appointmentTime = getAppointmentTime(item);

    const openDetail = () => {
      router.push({ pathname: "/appointment/appointment-detail", params: { id: String(item.id) } });
    };

    const handlePrimary = () => {
      if (isActive) {
        if (!isJoinable) {
          showAlert("Bilgi", joinState.message);
          return;
        }
        router.push({ pathname: "/appointment/appointmentroom", params: { appointment_id: String(item.id) } });
        return;
      }
      if (role === "psychologist") return openDetail();
      if (!isRated) {
        router.push({
          pathname: "/appointment/rate",
          params: { appointment_id: String(item.id) },
        });
        return;
      }
      const otherId = other?.id;
      if (!otherId) return openDetail();
      router.push({ pathname: "/appointment/book", params: { id: String(otherId) } });
    };

    return (
      <View style={styles.card}>
        <View style={styles.cardInner}>
          <View style={styles.personRow}>
            <View style={styles.avatarShell}>
              {avatarUrl ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{getInitials(name)}</Text>
                </View>
              )}
            </View>

            <View style={styles.personInfo}>
              <View style={styles.personTopRow}>
                <TurkishUppercaseText style={styles.typeLabel}>{item?.session_type || item?.type || "Online Seans"}</TurkishUppercaseText>
                <View style={[styles.statusBadge, isActive ? styles.statusActive : styles.statusPast]}>
                  <Text style={[styles.statusText, isActive ? styles.statusTextActive : styles.statusTextPast]}>{isActive ? "Aktif" : "Geçmiş"}</Text>
                </View>
              </View>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.subtitle}>{item?.note || (role === "psychologist" ? "Danışan Görüşmesi" : "Uzman Görüşmesi")}</Text>
            </View>
          </View>

          <View style={styles.liveInfoRow}>
            <MaterialIcons name={isActive ? "videocam" : "history"} size={13} color={isActive ? "#16A34A" : "#94A3B8"} />
            <Text style={[styles.liveInfoText, isActive ? styles.liveInfoTextActive : styles.liveInfoTextPast]}>
              {isActive
                ? joinState.canJoin
                  ? "Seans bağlantısı hazır"
                  : joinState.reason === "expired"
                    ? "Randevu saati geçti"
                    : joinState.reason === "too_early"
                      ? "Bağlantı 1 saat kala açılır"
                      : "Bu randevu için bağlantı şu anda kapalı"
                : "Bu seans tamamlandı"}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaBox}>
              <MaterialIcons name="calendar-today" size={16} color={PRIMARY} />
              <Text style={styles.metaText}>{formatDate(appointmentDate, appointmentTime || "00:00")}</Text>
            </View>
            <View style={styles.metaBox}>
              <MaterialIcons name="schedule" size={16} color={PRIMARY} />
              <Text style={styles.metaText}>{formatTime(appointmentTime)}</Text>
            </View>
          </View>

          <View style={styles.buttonRow}>
            <AppButton
              title={
                isActive
                  ? "Seansa Katıl"
                  : role === "psychologist"
                    ? "Detaylar"
                    : isRated
                      ? "Tekrar Randevu Al"
                      : "Değerlendir"
              }
              variant={isActive ? "primary" : "soft"}
              size="sm"
              style={styles.buttonItem}
              onPress={handlePrimary}
            />
            <AppButton
              title={isActive ? "Detaylar & İptal" : "Detaylar"}
              variant={isActive ? "outline" : "ghost"}
              size="sm"
              style={styles.buttonItem}
              onPress={openDetail}
            />
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top","right","left"]}>
      <View style={styles.headerShell}>
        <AppHeader
          title="Randevularım"
          subtitle="Aktif ve geçmiş seansların"
          showBack
          onBackPress={handleBack}
          centerTitle={false}
          bordered
          iconButtonStyle={styles.headerIconButton}
          titleStyle={styles.headerTitle}
          subtitleStyle={styles.headerSubtitle}
        />
      </View>

      <View style={styles.tabsRow}>
        {["aktif", "gecmis"].map((tab) => (
          <TouchableOpacity key={tab} style={[styles.tabItem, activeTab === tab && styles.tabItemActive]} onPress={() => setActiveTab(tab)}>
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab === "aktif" ? "Aktif" : "Geçmiş"}</Text>
            <View style={[styles.tabCountPill, activeTab === tab && styles.tabCountPillActive]}>
              <Text style={[styles.tabCountText, activeTab === tab && styles.tabCountTextActive]}>
                {tabCounts[tab]}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
          {[0, 1, 2].map((index) => renderSkeletonCard(`appointment-skeleton-${index}`))}
        </ScrollView>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyStateShell}>
          <EmptyState
            icon={activeTab === "aktif" ? "event-available" : "history-toggle-off"}
            title={activeTab === "aktif" ? "Henüz aktif randevun görünmüyor" : "Geçmiş randevu bulunmuyor"}
            text={
              activeTab === "aktif"
                ? "Yeni bir uzmanla görüşme planladığında yaklaşan seansların burada listelenecek."
                : "Tamamlanan görüşmelerin olduğunda geçmiş kayıtların bu alanda görünecek."
            }
            containerStyle={styles.emptyStateCard}
            iconWrapStyle={styles.emptyStateIcon}
          />
          {role !== "psychologist" ? (
            <AppButton
              title="Terapi Merkezi"
              variant="soft"
              size="md"
              onPress={() => router.replace("/appointment")}
            />
          ) : null}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        />
      )}

      <AppAlert visible={alert.visible} title={alert.title} message={alert.message} onClose={() => setAlert({ visible: false, title: "", message: "" })} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  headerShell: {
    backgroundColor: "#FFFFFF",
    paddingTop: 8,
    paddingBottom: 0,
  },
  headerIconButton: {
    borderColor: "#DCE2EA",
    backgroundColor: "#FFFFFF",
  },
  headerTitle: { fontSize: 17, fontWeight: "800", color: "#121826" },
  headerSubtitle: { fontSize: 12, color: "#8A94A6", marginTop: 2 },
  tabsRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: "#F7F8FA",
    borderRadius: 18,
    padding: 4,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    flexDirection: "row",
    gap: 8,
  },
  tabItemActive: { backgroundColor: "#000000" },
  tabText: { fontSize: 13, fontWeight: "800", color: "#94A3B8" },
  tabTextActive: { color: "#FFFFFF" },
  tabCountPill: {
    minWidth: 24,
    height: 22,
    borderRadius: 999,
    paddingHorizontal: 6,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  tabCountPillActive: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  tabCountText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94A3B8",
  },
  tabCountTextActive: {
    color: "#FFFFFF",
  },
  emptyStateShell: { flex: 1, paddingTop: 8, paddingHorizontal: 16, gap: 12 , ...EMPTY_LAYOUT },
  emptyStateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#EDF1F5",
    paddingVertical: 18,
   ...EMPTY_LAYOUT },
  emptyStateIcon: {
    backgroundColor: `${PRIMARY}12`,
   ...EMPTY_LAYOUT },
  listContent: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: 32, gap: 12 },
  card: {
    backgroundColor: CARD_BG,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  cardInner: { padding: 14 },
  personRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 12 },
  avatarShell: {
    width: 68,
    height: 68,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EEF2F6",
  },
  avatar: { width: 68, height: 68 },
  avatarFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  avatarInitials: { fontSize: 20, fontWeight: "900", color: PRIMARY },
  personInfo: { flex: 1, minWidth: 0 },
  personTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  typeLabel: { fontSize: 10, fontWeight: "700", color: PRIMARY, letterSpacing: 0.8, textTransform: "uppercase", flex: 1 },
  name: { fontSize: 15, fontWeight: "800", color: "#1F2937", lineHeight: 20 },
  subtitle: { marginTop: 3, fontSize: 12, color: "#667085", lineHeight: 17 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, flexShrink: 0 },
  statusActive: { backgroundColor: "#DCFCE7" },
  statusPast: { backgroundColor: "#F3F4F6" },
  statusText: { fontSize: 11, fontWeight: "700" },
  statusTextActive: { color: "#16A34A" },
  statusTextPast: { color: "#7C8595" },
  liveInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 12,
  },
  liveInfoText: {
    fontSize: 11,
    fontWeight: "700",
  },
  liveInfoTextActive: {
    color: "#16A34A",
  },
  liveInfoTextPast: {
    color: "#94A3B8",
  },
  metaRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  metaBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 11,
    borderWidth: 1,
    borderColor: "#EEF1F5",
  },
  metaText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#121826" },
  buttonRow: { flexDirection: "row", gap: 10 },
  buttonItem: { flex: 1 },
  skeletonBlock: {
    backgroundColor: "#E9EDF3",
    borderRadius: 12,
  },
  skeletonLabel: {
    width: "38%",
    height: 10,
    borderRadius: 999,
  },
  skeletonTitle: {
    width: "64%",
    height: 14,
    borderRadius: 999,
  },
  skeletonSubtitle: {
    width: "78%",
    height: 11,
    borderRadius: 999,
  },
  skeletonStatus: {
    width: 56,
    height: 24,
    borderRadius: 999,
  },
  skeletonMetaBox: {
    justifyContent: "center",
  },
  skeletonMetaLine: {
    width: "76%",
    height: 11,
    borderRadius: 999,
  },
  skeletonButton: {
    flex: 1,
    height: 40,
    borderRadius: 13,
  },
});
