import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Modal from "../components/AppModal";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppButton from "../components/AppButton";
import AvatarWithFallback from "../components/AvatarWithFallback";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";
import AppAlert from "../components/AppAlert";
import {
  buildVisibleSlotsFromSettings,
  createDefaultPsychologistSettings,
  getPsychologistSettingsFromProfile,
  isWorkingDayEnabled,
} from "../src/lib/psychologistAvailability";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const SURFACE = "#F7F8FA";
const TEXT_DARK = "#202531";
const TEXT_MUTED = "#7A8190";

const formatDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export default function AppointmentBookingScreen() {
  const { id } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedHour, setSelectedHour] = useState(null);
  const [sessionNote, setSessionNote] = useState("");
  const [psychologist, setPsychologist] = useState(null);
  const [selectedArea, setSelectedArea] = useState(null);
  const [calendarMonth, setCalendarMonth] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
  );
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });
  const [successVisible, setSuccessVisible] = useState(false);
  const [currentRole, setCurrentRole] = useState(null);
  const [psychologistSettings, setPsychologistSettings] = useState(createDefaultPsychologistSettings());

  const dayKey = useMemo(() => formatDateKey(selectedDate), [selectedDate]);
  const appointmentFee = useMemo(
    () =>
      Number(
        psychologist?.appointment_fee ?? psychologist?.session_fee ?? psychologist?.session_price ?? psychologist?.price ?? 850
      ) || 850,
    [psychologist]
  );
  const isPsychologist = currentRole === "psychologist";

  const weekdayLabels = ["PT", "SA", "ÇA", "PE", "CU", "CT", "PZ"];

  const monthLabel = useMemo(() => {
    return calendarMonth.toLocaleDateString("tr-TR", {
      month: "long",
      year: "numeric",
    });
  }, [calendarMonth]);

  const today = useMemo(() => new Date(new Date().setHours(0, 0, 0, 0)), []);

  const monthGrid = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startIndex = (firstDay.getDay() + 6) % 7; // Monday start
    const totalDays = lastDay.getDate();
    const weeks = [];
    let day = 1;
    for (let i = 0; i < 6; i += 1) {
      const week = [];
      for (let j = 0; j < 7; j += 1) {
        if ((i === 0 && j < startIndex) || day > totalDays) {
          week.push(null);
        } else {
          week.push(new Date(year, month, day));
          day += 1;
        }
      }
      weeks.push(week);
      if (day > totalDays) break;
    }
    return weeks;
  }, [calendarMonth]);

  const showAlert = (title, message) => {
    setAlert({ visible: true, title, message });
  };

  const moveCalendarMonth = (offset) => {
    const targetMonth = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth() + offset,
      1
    );
    setCalendarMonth(targetMonth);

    const targetYear = targetMonth.getFullYear();
    const targetMonthIndex = targetMonth.getMonth();
    const isSameMonthAsSelection =
      selectedDate.getFullYear() === targetYear &&
      selectedDate.getMonth() === targetMonthIndex;

    if (!isSameMonthAsSelection) {
      const firstSelectableDate =
        today.getFullYear() === targetYear && today.getMonth() === targetMonthIndex
          ? today
          : new Date(targetYear, targetMonthIndex, 1);
      setSelectedDate(firstSelectableDate);
      setSelectedHour(null);
    }
  };

  const fetchPsychologist = async () => {
    if (!id) return;
    try {
      const { data } = await apiClient.get(`/psychologists/${id}`);
      const merged = await getPsychologistSettingsFromProfile(data || {});
      setPsychologistSettings(merged);
      setPsychologist({
        ...(data || {}),
        appointment_fee: merged.appointmentFee,
        session_fee: merged.appointmentFee,
        psychologist_settings: merged,
      });
    } catch (err) {
      setPsychologist(null);
      setPsychologistSettings(createDefaultPsychologistSettings());
    }
  };

  const fetchSlots = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await apiClient.get(`/psychologists/${id}/slots`, {
        params: { start: dayKey, end: dayKey },
      });
      setSlots(data || []);
    } catch (err) {
      setSlots([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("user");
        const parsed = raw ? JSON.parse(raw) : null;
        setCurrentRole(parsed?.role || "user");
      } catch {
        setCurrentRole("user");
      }
    })();
  }, []);

  useEffect(() => {
    fetchPsychologist();
    fetchSlots();
  }, [id, dayKey]);

  useEffect(() => {
    setCalendarMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    setSelectedHour(null);
  }, [selectedDate]);

  const visibleSlots = useMemo(
    () =>
      buildVisibleSlotsFromSettings({
        settings: psychologistSettings,
        date: selectedDate,
        slots,
      }),
    [psychologistSettings, selectedDate, slots]
  );

  const selectedDayAvailable = useMemo(
    () => isWorkingDayEnabled(psychologistSettings, selectedDate),
    [psychologistSettings, selectedDate]
  );

  useEffect(() => {
    if (!isPsychologist) return;
    setAlert({
      visible: true,
      title: "Erişim Yok",
      message: "Psikolog hesabıyla randevu alamazsınız.",
    });
  }, [isPsychologist]);

  const handleBook = async () => {
    if (isPsychologist) {
      showAlert("Erişim Yok", "Psikolog hesabıyla randevu alamazsınız.");
      return;
    }
    if (selectedHour === null || !selectedArea) return;
    const raw = psychologist?.profile_image || psychologist?.avatar_url;
    const imageUrl = raw
      ? raw.startsWith("http")
        ? raw
        : `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`
      : "";
    router.push({
      pathname: "/appointment/payment",
      params: {
        id: String(id || ""),
        name: psychologist?.name || "Psikolog",
        avatar: imageUrl,
        date: dayKey,
        hour: String(selectedHour),
        area: selectedArea?.title || "",
        price: String(appointmentFee),
        note: sessionNote.trim(),
      },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {currentRole === null ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={PRIMARY} />
        </View>
      ) : null}

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 8}
      >
        <View style={styles.pageHeader}>
          <AppHeader
            title="Randevu Al"
            subtitle="Uygun gün ve saati planla"
            showBack
            onBackPress={() => router.back()}
            backgroundColor={BG}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 72 }]}
        >
          {psychologist ? (
          <View style={styles.profileCard}>
            {(() => {
              const raw = psychologist?.profile_image || psychologist?.avatar_url;
              const imageUrl = raw
                ? raw.startsWith("http")
                  ? raw
                  : `${API_CONFIG.FRONT_URL}${raw.replace(/^\/?/, "")}`
                : null;
              return (
                <View style={styles.profileAvatar}>
                  <AvatarWithFallback
                    uri={imageUrl}
                    label={psychologist?.name || "Psikolog"}
                    style={styles.profileImage}
                  />
                  <View style={styles.profileStatus} />
                </View>
              );
            })()}
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{psychologist?.name || "Psikolog"}</Text>
              <Text style={styles.profileRole}>Klinik Psikolog</Text>
              <Text style={styles.profileMeta}>45 dk online seans</Text>
            </View>
            <View style={styles.pricePill}>
              <Text style={styles.pricePillText}>
                ₺{appointmentFee.toLocaleString("tr-TR")}
              </Text>
            </View>
          </View>
          ) : null}

          <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeading}>Danışmanlık Alanı</Text>
          <Text style={styles.sectionSubheading}>Görüşmenin odak alanını seçerek devam et.</Text>
          <View style={styles.areaGrid}>
            {(psychologist?.service_areas?.length
              ? psychologist.service_areas
              : [{ id: "general", title: "Genel", icon: "person" }]
            ).map((area) => {
              const isSelected = selectedArea?.id === area.id;
              return (
                <TouchableOpacity
                  key={area.id || area.title}
                  style={[styles.areaCard, isSelected && styles.areaCardActive]}
                  onPress={() => setSelectedArea(area)}
                >
                  <Text style={[styles.areaText, isSelected && styles.areaTextActive]}>
                    {area.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          </View>

          <View style={styles.sectionBlock}>
          <View style={styles.dateHeaderRow}>
            <View style={styles.dateHeaderCopy}>
              <Text style={styles.sectionHeadingSmall}>Tarih Seçin</Text>
              <Text style={styles.sectionSubheadingInline}>Takvimden uygun günü işaretleyin.</Text>
            </View>
            <View style={styles.monthSwitcher}>
              <TouchableOpacity
                onPress={() => moveCalendarMonth(-1)}
                style={styles.monthNavButton}
              >
                <Ionicons name="chevron-back" size={16} color={PRIMARY} />
              </TouchableOpacity>
              <Text style={styles.monthText}>{monthLabel}</Text>
              <TouchableOpacity
                onPress={() => moveCalendarMonth(1)}
                style={styles.monthNavButton}
              >
                <Ionicons name="chevron-forward" size={16} color={PRIMARY} />
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.calendarCard}>
            <View style={styles.weekRow}>
              {weekdayLabels.map((label) => (
                <Text key={label} style={styles.weekLabel}>{label}</Text>
              ))}
            </View>
            {monthGrid.map((week, idx) => (
              <View key={`week-${idx}`} style={styles.weekRow}>
                {week.map((date, j) => {
                  if (!date) {
                    return <View key={`empty-${idx}-${j}`} style={styles.dayCell} />;
                  }
                  const isToday = formatDateKey(date) === formatDateKey(new Date());
                  const isSelected = formatDateKey(date) === dayKey;
                  const isPast = date < new Date(new Date().setHours(0, 0, 0, 0));
                  const isClosedDay = !isWorkingDayEnabled(psychologistSettings, date);
                  return (
                    <TouchableOpacity
                      key={date.toISOString()}
                      style={[
                        styles.dayCell,
                        isSelected && styles.daySelected,
                        isToday && styles.dayToday,
                        (isPast || isClosedDay) && styles.dayDisabled,
                      ]}
                      disabled={isPast || isClosedDay}
                      onPress={() => setSelectedDate(date)}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          isSelected && styles.dayTextSelected,
                          (isPast || isClosedDay) && styles.dayTextDisabled,
                        ]}
                      >
                        {date.getDate()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
          </View>

          <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeadingSmall}>Saat Seçin</Text>
          <Text style={styles.subtleText}>Müsait saatlerden birini seç.</Text>
          {loading ? (
            <ActivityIndicator color={PRIMARY} />
          ) : !selectedDayAvailable ? (
            <Text style={styles.emptyText}>Psikolog bu gün çalışmıyor.</Text>
          ) : visibleSlots.length === 0 ? (
            <Text style={styles.emptyText}>Bu gün için boş saat yok.</Text>
          ) : (
            <View style={styles.slotGrid}>
              {visibleSlots.map((slot) => {
                const now = new Date();
                const isToday = dayKey === formatDateKey(now);
                const isPastSlot = isToday && slot.hour <= now.getHours();
                const disabled = slot.status !== "available" || isPastSlot;
                const isSelected = selectedHour === slot.hour;
                return (
                  <TouchableOpacity
                    key={`${slot.date}-${slot.hour}`}
                    disabled={disabled}
                    onPress={() => setSelectedHour(slot.hour)}
                    style={[
                      styles.slotItem,
                      disabled && styles.slotDisabled,
                      isSelected && styles.slotSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.slotText,
                        disabled && styles.slotTextDisabled,
                        isSelected && styles.slotTextSelected,
                      ]}
                    >
                      {String(slot.hour).padStart(2, "0")}:00
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          </View>

          <View style={styles.sectionBlock}>
          <Text style={styles.sectionHeadingSmall}>Seans Notu</Text>
          <Text style={styles.subtleText}>İstersen psikoloğun görmesi için kısa bir not bırakabilirsin.</Text>
          <View style={styles.noteCard}>
            <TextInput
              value={sessionNote}
              onChangeText={setSessionNote}
              onFocus={() => {
                requestAnimationFrame(() => {
                  scrollRef.current?.scrollToEnd?.({ animated: true });
                });
              }}
              placeholder="Konuşmak istediğin konu veya paylaşmak istediğin kısa bir detay yaz..."
              placeholderTextColor="#98A2B3"
              multiline
              maxLength={255}
              textAlignVertical="top"
              style={formFieldStyle(styles.noteInput, true)}
            />
            <Text style={styles.noteCount}>{sessionNote.length}/255</Text>
          </View>
          </View>
          {selectedArea?.title && selectedDate && selectedHour !== null ? (
          <View style={styles.summaryCard}>
            <View style={styles.summaryIcon}>
              <Ionicons name="information" size={16} color="#fff" />
            </View>
            <Text style={styles.summaryText}>
              <Text style={styles.summaryStrong}>{selectedArea.title}</Text> randevunuz{" "}
              <Text style={styles.summaryStrong}>
                {selectedDate.toLocaleDateString("tr-TR", {
                  day: "numeric",
                  month: "long",
                  weekday: "long",
                })}
              </Text>{" "}
              günü saat{" "}
              <Text style={styles.summaryStrong}>
                {String(selectedHour).padStart(2, "0")}:00
              </Text>{" "}
              olarak planlanacaktır.
            </Text>
            </View>
          ) : null}

          <AppButton
            title="Randevu Onayla"
            variant="primary"
            size="lg"
            fullWidth
            disabled={!selectedHour || !selectedArea}
            loading={saving}
            onPress={handleBook}
          />
        </ScrollView>
      </KeyboardAvoidingView>

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => {
          const shouldRedirect = isPsychologist;
          setAlert({ visible: false, title: "", message: "" });
          if (shouldRedirect) {
            router.replace("/appointment/list");
          }
        }}
      />

      <Modal
        visible={successVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSuccessVisible(false)}
      >
        <View style={styles.successOverlay}>
          <View style={styles.successCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
            <View style={styles.successIcon}>
              <Ionicons name="checkmark" size={22} color="#fff" />
            </View>
            <Text style={styles.successTitle}>Başarılı</Text>
            <Text style={styles.successText}>
              Randevu başarıyla oluşturuldu.
            </Text>
            <AppButton
              title="Randevularıma Git"
              variant="primary"
              size="md"
              fullWidth
              onPress={() => {
                setSuccessVisible(false);
                try {
                  router.dismissAll();
                } catch {}
                router.replace({ pathname: "/appointment/list", params: { returnTo: "/" } });
              }}
            />
            <AppButton
              title="Kapat"
              variant="ghost"
              size="sm"
              fullWidth
              onPress={() => setSuccessVisible(false)}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  flex: {
    flex: 1,
  },
  loadingWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BG,
    zIndex: 20,
  },
  pageHeader: {
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  backIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E4E6EC",
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  headerSpacer: {
    width: 36,
  },
  pageTitle: {
    fontSize: 15,
    fontFamily: "Roboto-Bold",
    color: TEXT_DARK,
  },
  pageSubtitle: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: "Roboto",
    color: TEXT_MUTED,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 40,
  },
  profileCard: {
    backgroundColor: PRIMARY,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#D96028",
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 3,
  },
  profileAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    overflow: "hidden",
    backgroundColor: "#F8EDE7",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  profileImage: {
    width: "100%",
    height: "100%",
  },
  profileStatus: {
    position: "absolute",
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#22c55e",
    borderWidth: 2,
    borderColor: "#fff",
  },
  profileName: {
    fontSize: 16,
    fontFamily: "Roboto-Bold",
    color: "#FFFFFF",
  },
  profileRole: {
    marginTop: 2,
    fontSize: 12,
    color: "rgba(255,255,255,0.96)",
    fontFamily: "Roboto-Medium",
  },
  profileMeta: {
    marginTop: 3,
    fontSize: 12,
    color: "rgba(255,255,255,0.78)",
    fontFamily: "Roboto",
  },
  pricePill: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  pricePillText: {
    color: "#FFFFFF",
    fontFamily: "Roboto-Bold",
    fontSize: 13,
  },
  sectionHeading: {
    fontSize: 16,
    color: TEXT_DARK,
    fontFamily: "Roboto-Bold",
    lineHeight: 22,
  },
  sectionSubheading: {
    marginTop: 6,
    marginBottom: 14,
    fontSize: 13,
    lineHeight: 20,
    color: TEXT_MUTED,
    fontFamily: "Roboto",
  },
  sectionHeadingSmall: {
    fontSize: 15,
    color: TEXT_DARK,
    fontFamily: "Roboto-Bold",
  },
  sectionSubheadingInline: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 18,
    color: TEXT_MUTED,
    fontFamily: "Roboto",
  },
  sectionBlock: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: "#ECEFF3",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 18,
    elevation: 2,
    marginBottom: 16,
  },
  areaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  areaCard: {
    width: "47%",
    backgroundColor: SURFACE,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  areaCardActive: {
    borderColor: PRIMARY,
    backgroundColor: "#FFF6F1",
  },
  areaIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  areaIconWrapActive: {
    backgroundColor: PRIMARY,
  },
  areaText: {
    fontSize: 13,
    fontFamily: "Roboto-Medium",
    color: "#1f2937",
  },
  areaTextActive: {
    color: PRIMARY,
    fontFamily: "Roboto-Bold",
  },
  dateHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    gap: 12,
  },
  dateHeaderCopy: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  monthText: {
    fontSize: 13,
    color: PRIMARY,
    fontFamily: "Roboto-Medium",
    textTransform: "capitalize",
    flexShrink: 1,
    minWidth: 0,
  },
  monthSwitcher: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "center",
    flexShrink: 1,
    minWidth: 0,
  },
  monthNavButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#FFF3EC",
    alignItems: "center",
    justifyContent: "center",
  },
  calendarCard: {
    backgroundColor: SURFACE,
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  weekRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  weekLabel: {
    width: "14%",
    textAlign: "center",
    color: "#94a3b8",
    fontSize: 11,
    fontFamily: "Roboto-Medium",
  },
  dayCell: {
    width: "14%",
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  dayText: {
    fontSize: 13,
    color: "#1f2937",
    fontFamily: "Roboto-Medium",
  },
  daySelected: {
    backgroundColor: PRIMARY,
  },
  dayTextSelected: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
  dayToday: {
    borderWidth: 1,
    borderColor: PRIMARY,
  },
  dayDisabled: {
    opacity: 0.4,
  },
  dayTextDisabled: {
    color: "#9aa3af",
  },
  subtleText: {
    marginTop: 4,
    marginBottom: 12,
    color: TEXT_MUTED,
    fontSize: 12,
    fontFamily: "Roboto",
  },
  noteCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6EAF0",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  noteInput: {
    minHeight: 108,
    fontSize: 14,
    lineHeight: 21,
    color: TEXT_DARK,
    fontFamily: "Roboto",
  },
  noteCount: {
    marginTop: 8,
    textAlign: "right",
    fontSize: 12,
    color: "#98A2B3",
    fontFamily: "Roboto-Medium",
  },
  emptyText: {
    color: TEXT_MUTED,
    fontSize: 13,
    fontFamily: "Roboto-Medium",
   ...EMPTY_DESCRIPTION },
  slotGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  slotItem: {
    width: "30%",
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E9EDF3",
    alignItems: "center",
    backgroundColor: SURFACE,
  },
  slotText: {
    color: "#1f2937",
    fontFamily: "Roboto-Medium",
  },
  slotDisabled: {
    backgroundColor: "#F1F3F6",
    borderColor: "#E9EDF3",
  },
  slotTextDisabled: {
    color: "#9CA3AF",
  },
  slotSelected: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  slotTextSelected: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
  },
  summaryCard: {
    marginTop: 2,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#F2D8CB",
    padding: 16,
    backgroundColor: "#FFF7F3",
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    marginBottom: 4,
  },
  summaryIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryText: {
    flex: 1,
    fontSize: 13,
    color: "#6B5A53",
    lineHeight: 20,
    fontFamily: "Roboto",
  },
  summaryNoteBox: {
    marginTop: 12,
    marginLeft: 38,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F2D8CB",
  },
  summaryNoteLabel: {
    fontSize: 12,
    color: "#9B7769",
    marginBottom: 4,
    fontFamily: "Roboto-Medium",
  },
  summaryNoteText: {
    fontSize: 13,
    lineHeight: 19,
    color: "#6B5A53",
    fontFamily: "Roboto",
  },
  summaryStrong: {
    color: TEXT_DARK,
    fontFamily: "Roboto-Bold",
  },
  bookButton: {
    marginTop: 20,
    backgroundColor: PRIMARY,
    borderRadius: 20,
    paddingVertical: 17,
    alignItems: "center",
    shadowColor: PRIMARY,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    elevation: 4,
  },
  bookDisabled: {
    opacity: 0.6,
  },
  bookText: {
    color: "#fff",
    fontFamily: "Roboto-Bold",
    fontSize: 15,
  },
  successOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    alignItems: "stretch",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0,
  },
  successCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 20,
    alignItems: "center",

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  successIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  successTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#3a1f1a",
    marginBottom: 6,
  },
  successText: {
    fontSize: 14,
    color: "#6b4a3f",
    textAlign: "center",
    marginBottom: 14,
  },
  successButton: {
    backgroundColor: PRIMARY,
    paddingVertical: 10,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginBottom: 8,
  },
  successButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
  successGhost: {
    paddingVertical: 6,
  },
  successGhostText: {
    color: PRIMARY,
    fontWeight: "600",
  },
  fieldOption: {},
  fieldOptionText: {},
});
