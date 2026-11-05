import { Ionicons } from "@expo/vector-icons";
import * as Calendar from "expo-calendar";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Image, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import AppButton from "../components/AppButton";
import AppHeader from "../components/AppHeader";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const BORDER = "#E8ECF2";
const TEXT = "#172033";
const MUTED = "#667085";
const DUYONA_CALENDAR_TITLE = "Duyona";

const getInitials = (value = "") =>
  String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr-TR"))
    .join("") || "PS";

export default function AppointmentSuccessScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [savingToCalendar, setSavingToCalendar] = useState(false);
  const [alertState, setAlertState] = useState({
    visible: false,
    title: "",
    message: "",
  });
  const hour = params?.hour ? Number(params.hour) : null;
  const appointmentDateKey = String(params?.date || "");

  const appointmentDate = useMemo(() => {
    if (!appointmentDateKey) return null;
    const [year, month, day] = appointmentDateKey.split("-").map((value) => Number(value));
    if (!year || !month || !day) return null;
    return new Date(year, month - 1, day);
  }, [appointmentDateKey]);

  const dateText = useMemo(() => {
    if (!appointmentDate || hour === null) return "-";
    return appointmentDate.toLocaleDateString("tr-TR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      weekday: "long",
    });
  }, [appointmentDate, hour]);
  const psychologistName = String(params?.name || "Psikolog");
  const initials = useMemo(() => getInitials(psychologistName), [psychologistName]);
  const startDate = useMemo(() => {
    if (!appointmentDate || hour === null) return null;
    return new Date(
      appointmentDate.getFullYear(),
      appointmentDate.getMonth(),
      appointmentDate.getDate(),
      hour,
      0,
      0,
      0
    );
  }, [appointmentDate, hour]);
  const endDate = useMemo(() => {
    if (!startDate) return null;
    return new Date(startDate.getTime() + 50 * 60 * 1000);
  }, [startDate]);

  const showAlert = (title, message) => {
    setAlertState({
      visible: true,
      title,
      message,
    });
  };

  const closeAlert = () => {
    setAlertState((prev) => ({ ...prev, visible: false }));
  };

  const ensureAndroidLocalCalendarId = async () => {
    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const existing = calendars.find(
      (calendar) =>
        calendar?.allowsModifications &&
        String(calendar?.title || "").trim().toLowerCase() === DUYONA_CALENDAR_TITLE.toLowerCase()
    );
    if (existing?.id) return existing.id;

    const createdId = await Calendar.createCalendarAsync({
      title: DUYONA_CALENDAR_TITLE,
      color: PRIMARY,
      entityType: Calendar.EntityTypes.EVENT,
      name: "duyona-local-calendar",
      ownerAccount: "personal",
      accessLevel: Calendar.CalendarAccessLevel.OWNER,
      source: {
        isLocalAccount: true,
        name: DUYONA_CALENDAR_TITLE,
      },
    });

    return createdId || null;
  };

  const resolveWritableCalendarId = async () => {
    if (Platform.OS === "android") {
      const androidCalendarId = await ensureAndroidLocalCalendarId();
      if (androidCalendarId) return androidCalendarId;
    }

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const writable = calendars.find((calendar) => calendar?.allowsModifications && calendar?.isPrimary);
    if (writable?.id) return writable.id;

    const writableFallback = calendars.find((calendar) => calendar?.allowsModifications);
    if (writableFallback?.id) return writableFallback.id;

    if (typeof Calendar.getDefaultCalendarAsync === "function") {
      const defaultCalendar = await Calendar.getDefaultCalendarAsync();
      if (defaultCalendar?.id) return defaultCalendar.id;
    }

    return null;
  };

  const handleAddToCalendar = async () => {
    if (!startDate || !endDate || savingToCalendar) {
      if (!startDate || !endDate) {
        showAlert("Takvim", "Randevu tarihi bulunamadı.");
      }
      return;
    }

    try {
      setSavingToCalendar(true);
      const permission = await Calendar.requestCalendarPermissionsAsync();
      if (permission.status !== "granted") {
        showAlert("Takvim İzni Gerekli", "Randevuyu takvime eklemek için takvim izni vermelisin.");
        return;
      }

      const calendarId = await resolveWritableCalendarId();
      if (!calendarId) {
        showAlert("Takvim", "Telefonunda yazılabilir bir takvim bulunamadı.");
        return;
      }

      await Calendar.createEventAsync(calendarId, {
        title: `Duyona Seansı - ${psychologistName}`,
        startDate,
        endDate,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        location: "Online Video Görüşme",
        notes: `${psychologistName} ile Duyona üzerinden planlanan online terapi seansı.`,
        alarms: [{ relativeOffset: -60 }],
      });

      showAlert("Takvime Eklendi", "Randevun telefon takvimine başarıyla eklendi.");
    } catch {
      showAlert("Takvim", "Randevu takvime eklenemedi. Lütfen tekrar dene.");
    } finally {
      setSavingToCalendar(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top","left","right"]}>
      <View style={styles.header}>
        <AppHeader
          title="Randevu Oluşturuldu"
          showBack
          leftIcon="close"
          onBackPress={() => router.back()}
          backgroundColor={BG}
        />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}>
        <View style={styles.heroCard}>
          <View style={styles.rings}>
            <View style={styles.ringOuter}>
              <View style={styles.ringInner}>
                <Ionicons name="checkmark" size={28} color="#fff" />
              </View>
            </View>
            <View style={[styles.ringDot, { top: 10, right: 28 }]} />
            <View style={[styles.ringDot, { bottom: 8, left: 20 }]} />
          </View>

          <Text style={styles.title}>Randevunuz başarıyla oluşturuldu</Text>
          <Text style={styles.subTitle}>
            Seans detayları hazır. Görüşme saatinden önce randevu listenizden kolayca erişebilirsiniz.
          </Text>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.avatarWrap}>
              {params?.avatar ? (
                <Image source={{ uri: params.avatar }} style={styles.avatar} />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
              )}
            </View>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryName}>{psychologistName}</Text>
              <Text style={styles.summaryRole}>Klinik Psikolog</Text>
            </View>
            <View style={styles.statusPill}>
              <Ionicons name="shield-checkmark" size={14} color={PRIMARY} />
              <Text style={styles.statusPillText}>Onaylandı</Text>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.summaryItem}>
              <View style={styles.iconCircle}>
                <Ionicons name="calendar-outline" size={16} color={PRIMARY} />
              </View>
              <View style={styles.itemTextWrap}>
                <Text style={styles.itemLabel}>Tarih</Text>
                <Text style={styles.itemValue}>{dateText}</Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <View style={styles.iconCircle}>
                <Ionicons name="time-outline" size={16} color={PRIMARY} />
              </View>
              <View style={styles.itemTextWrap}>
                <Text style={styles.itemLabel}>Saat</Text>
                <Text style={styles.itemValue}>
                  {hour !== null ? `${String(hour).padStart(2, "0")}:00 - ${String(hour + 1).padStart(2, "0")}:00` : "-"}
                </Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <View style={styles.iconCircle}>
                <Ionicons name="videocam-outline" size={16} color={PRIMARY} />
              </View>
              <View style={styles.itemTextWrap}>
                <Text style={styles.itemLabel}>Görüşme Tipi</Text>
                <Text style={styles.itemValue}>Online Video Görüşme</Text>
              </View>
            </View>
            <View style={styles.summaryItem}>
              <View style={styles.iconCircle}>
                <Ionicons name="timer-outline" size={16} color={PRIMARY} />
              </View>
              <View style={styles.itemTextWrap}>
                <Text style={styles.itemLabel}>Süre</Text>
                <Text style={styles.itemValue}>50 dakika</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.actionRow}>
          <AppButton
            title="Takvime Ekle"
            variant="outline"
            size="lg"
            style={styles.actionButton}
            loading={savingToCalendar}
            onPress={handleAddToCalendar}
          />
          <AppButton
            title="Randevularım"
            size="lg"
            style={styles.actionButton}
            onPress={() => {
              try {
                router.dismissAll();
              } catch {}
              router.replace({ pathname: "/appointment/list", params: { returnTo: "/" } });
            }}
          />
        </View>
      </ScrollView>
      <AppAlert
        visible={alertState.visible}
        title={alertState.title}
        message={alertState.message}
        onClose={closeAlert}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  header: {
    backgroundColor: BG,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
    alignItems: "center",
  },
  heroCard: {
    width: "100%",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFF8F4",
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 20,
    alignItems: "center",
    marginBottom: 16,
  },
  rings: {
    marginBottom: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  ringOuter: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "#FBE6DA",
    alignItems: "center",
    justifyContent: "center",
  },
  ringInner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  ringDot: {
    position: "absolute",
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#F4C5B0",
  },
  title: {
    fontSize: 24,
    fontFamily: "Roboto-Bold",
    color: TEXT,
    textAlign: "center",
    marginBottom: 10,
  },
  subTitle: {
    fontSize: 14,
    color: MUTED,
    textAlign: "center",
    lineHeight: 21,
    fontFamily: "Roboto",
  },
  summaryCard: {
    width: "100%",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
    padding: 18,
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  avatarWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#FFF8F4",
  },
  avatar: {
    width: "100%",
    height: "100%",
  },
  avatarFallback: {
    width: "100%",
    height: "100%",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 18,
    color: TEXT,
    fontFamily: "Roboto-Bold",
    letterSpacing: 0.4,
  },
  summaryInfo: {
    flex: 1,
  },
  summaryName: {
    fontSize: 16,
    fontFamily: "Roboto-Bold",
    color: TEXT,
  },
  summaryRole: {
    fontSize: 12,
    color: PRIMARY,
    fontFamily: "Roboto-Medium",
    marginTop: 2,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFF2EB",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  statusPillText: {
    fontSize: 12,
    color: PRIMARY,
    fontFamily: "Roboto-Bold",
  },
  metaGrid: {
    gap: 10,
  },
  summaryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#FFF2EB",
    alignItems: "center",
    justifyContent: "center",
  },
  itemTextWrap: {
    flex: 1,
  },
  itemLabel: {
    fontSize: 11,
    color: MUTED,
    fontFamily: "Roboto-Medium",
    marginBottom: 2,
  },
  itemValue: {
    fontSize: 13,
    color: TEXT,
    fontFamily: "Roboto-Medium",
  },
  actionRow: {
    width: "100%",
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    flex: 1,
  },
});
