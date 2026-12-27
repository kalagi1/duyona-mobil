import { formFieldStyle } from "../src/theme/formInput";
import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import TurkishUppercaseText from "../components/TurkishUppercaseText";
import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect } from "../src/lib/safeNavigation";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import SnakeLoader from "../components/SnakeLoader";
import Modal from "../components/AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppAlert from "../components/AppAlert";
import AppHeader from "../components/AppHeader";
import SearchInput from "../components/SearchInput";
import { queryClient } from "../src/lib/queryClient";
import apiClient from "../src/lib/apiClient";
import { API_CONFIG } from "../src/config/api";
import { isAppointmentCancelled } from "../src/lib/appointmentDateTime";
import {
  appointmentsClientsQueryOptions,
  appointmentsMyQueryOptions,
  calendarSlotsQueryOptions,
  queryKeys,
} from "../src/services/queryOptions";

const PRIMARY = "#A34A38";
const BG = "#F8F6F6";
const MONTHS = [
  "Ocak",
  "Subat",
  "Mart",
  "Nisan",
  "Mayis",
  "Haziran",
  "Temmuz",
  "Agustos",
  "Eylul",
  "Ekim",
  "Kasim",
  "Aralik",
];
const DAYS = ["Pzt", "Sal", "Car", "Per", "Cum", "Cmt", "Paz"];
const HOURS = Array.from({ length: 14 }, (_, index) => index + 9);
const END_HOURS = Array.from({ length: 15 }, (_, index) => index + 10);

const STATUS_META = {
  appointment: {
    label: "Randevu",
    color: PRIMARY,
    bg: `${PRIMARY}14`,
    icon: "event",
  },
  available: {
    label: "Musait",
    color: "#0F9D58",
    bg: "#DCFCE7",
    icon: "check-circle",
  },
  unavailable: {
    label: "Musait Degil",
    color: "#D97706",
    bg: "#FEF3C7",
    icon: "remove-circle",
  },
  busy: {
    label: "Mesgul",
    color: "#2563EB",
    bg: "#DBEAFE",
    icon: "schedule",
  },
  off: {
    label: "Izinli",
    color: "#64748B",
    bg: "#E2E8F0",
    icon: "bedtime",
  },
};

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMonthRange(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  return {
    start: formatDateKey(start),
    end: formatDateKey(end),
  };
}

function buildMonthDays(date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const total = Math.ceil((startOffset + lastDay.getDate()) / 7) * 7;

  return Array.from({ length: total }, (_, index) => {
    const cellDate = new Date(year, month, index - startOffset + 1);
    return {
      date: cellDate,
      currentMonth: cellDate.getMonth() === month,
      key: formatDateKey(cellDate),
    };
  });
}

function formatHumanDate(dateString) {
  const date = new Date(`${dateString}T00:00:00`);
  return date.toLocaleDateString("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatTime(timeString) {
  const [hour, minute] = String(timeString || "").split(":");
  return `${String(hour || "00").padStart(2, "0")}:${String(minute || "00").padStart(2, "0")}`;
}

function getAvatarUrl(raw) {
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
  if (raw.startsWith("storage/")) return `${API_CONFIG.FRONT_URL}${raw}`;
  return `${API_CONFIG.FRONT_URL}storage/${raw.replace(/^\/?/, "")}`;
}

function getInitials(name) {
  return String(name || "Danisan")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toLocaleUpperCase("tr-TR");
}

export default function PsychologistCalendarScreen() {
  const insets = useSafeAreaInsets();
  const today = useMemo(() => new Date(), []);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [appointments, setAppointments] = useState([]);
  const [slots, setSlots] = useState([]);
  const [clients, setClients] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [loading, setLoading] = useState(false);
  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [slotStartHour, setSlotStartHour] = useState(10);
  const [slotEndHour, setSlotEndHour] = useState(11);
  const [slotStatus, setSlotStatus] = useState("unavailable");
  const [slotClientName, setSlotClientName] = useState("");
  const [slotNote, setSlotNote] = useState("");
  const [savingSlot, setSavingSlot] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });

  const showAlert = useCallback((title, message) => {
    setAlert({ visible: true, title, message });
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { start, end } = getMonthRange(currentMonth);
      const [appointmentsData, slotsData, clientsData] = await Promise.all([
        queryClient.fetchQuery(appointmentsMyQueryOptions()),
        queryClient.fetchQuery(calendarSlotsQueryOptions({ start, end })),
        queryClient.fetchQuery(appointmentsClientsQueryOptions()),
      ]);

      setAppointments(Array.isArray(appointmentsData) ? appointmentsData : []);
      setSlots(Array.isArray(slotsData) ? slotsData : []);
      setClients(Array.isArray(clientsData) ? clientsData : []);
    } catch (err) {
      setAppointments([]);
      setSlots([]);
      setClients([]);
      showAlert("Hata", err?.response?.data?.message || "Takvim verileri yuklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [currentMonth, showAlert]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const monthDays = useMemo(() => buildMonthDays(currentMonth), [currentMonth]);
  const selectedDateKey = useMemo(() => formatDateKey(selectedDate), [selectedDate]);
  const todayKey = useMemo(() => formatDateKey(today), [today]);

  const psychologistAppointments = useMemo(() => {
    return appointments.filter((item) => !!item?.client_user_id && !isAppointmentCancelled(item));
  }, [appointments]);

  const upcomingAppointments = useMemo(() => {
    const now = new Date();
    return psychologistAppointments
      .filter((item) => new Date(`${item.date}T${item.start_time}`).getTime() >= now.getTime())
      .sort(
        (a, b) =>
          new Date(`${a.date}T${a.start_time}`).getTime() -
          new Date(`${b.date}T${b.start_time}`).getTime()
      )
      .slice(0, 8);
  }, [psychologistAppointments]);

  const dayAppointments = useMemo(() => {
    return psychologistAppointments
      .filter((item) => item.date === selectedDateKey)
      .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));
  }, [psychologistAppointments, selectedDateKey]);

  const pastAppointments = useMemo(() => {
    const now = new Date();
    return dayAppointments.filter(
      (item) => new Date(`${item.date}T${item.start_time}`).getTime() < now.getTime()
    );
  }, [dayAppointments]);

  const futureAppointments = useMemo(() => {
    const now = new Date();
    return dayAppointments.filter(
      (item) => new Date(`${item.date}T${item.start_time}`).getTime() >= now.getTime()
    );
  }, [dayAppointments]);

  const daySlots = useMemo(() => {
    return slots
      .filter((item) => item.date === selectedDateKey)
      .sort((a, b) => Number(a.hour) - Number(b.hour));
  }, [slots, selectedDateKey]);

  const monthIndicators = useMemo(() => {
    const map = {};
    psychologistAppointments.forEach((item) => {
      const key = item.date;
      if (!map[key]) map[key] = { appointments: 0, slots: 0 };
      map[key].appointments += 1;
    });
    slots.forEach((item) => {
      const key = item.date;
      if (!map[key]) map[key] = { appointments: 0, slots: 0 };
      map[key].slots += 1;
    });
    return map;
  }, [psychologistAppointments, slots]);

  const filteredClients = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return clients;
    return clients.filter((item) => String(item?.name || "").toLowerCase().includes(query));
  }, [clients, searchText]);

  const selectedDateIsPast = useMemo(() => {
    return selectedDateKey < todayKey;
  }, [selectedDateKey, todayKey]);

  const openSlotModal = (hour = null) => {
    const existingSlot = daySlots.find((item) => Number(item.hour) === hour);
    const nextStart = hour ?? 10;
    const nextEnd = Math.min(nextStart + 1, 23);
    setSlotStartHour(nextStart);
    setSlotEndHour(nextEnd);
    setSlotStatus(existingSlot?.status || "unavailable");
    setSlotClientName(existingSlot?.client_name || "");
    setSlotNote(existingSlot?.note || "");
    setSlotModalVisible(true);
  };

  const saveSlot = async () => {
    if (slotStartHour === null || slotEndHour === null || slotEndHour <= slotStartHour) {
      showAlert("Saat Araligi", "Gecerli bir saat araligi secmelisin.");
      return;
    }
    if (slotStatus === "busy" && !slotClientName.trim()) {
      showAlert("Eksik Bilgi", "Mesgul saat icin danisan adi gerekli.");
      return;
    }
    setSavingSlot(true);
    try {
      const requests = [];
      for (let hour = slotStartHour; hour < slotEndHour; hour += 1) {
        requests.push(
          apiClient.post("/calendar/slots", {
            date: selectedDateKey,
            hour,
            status: slotStatus,
            client_name: slotStatus === "busy" ? slotClientName.trim() : null,
            note: slotNote.trim() || null,
          })
        );
      }
      await Promise.all(requests);
      setSlotModalVisible(false);
      const { start, end } = getMonthRange(currentMonth);
      await queryClient.invalidateQueries({ queryKey: queryKeys.calendarSlots({ start, end }) });
      await loadData();
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Saat durumu guncellenemedi.");
    } finally {
      setSavingSlot(false);
    }
  };

  const handleSearchClient = (client) => {
    const relatedAppointment = psychologistAppointments.find(
      (item) => String(item?.client?.id) === String(client.id)
    );
    if (relatedAppointment?.date) {
      const date = new Date(`${relatedAppointment.date}T12:00:00`);
      setCurrentMonth(date);
      setSelectedDate(date);
    }
    setSearchText("");
    setSearchOpen(false);
  };

  const renderAppointmentCard = (item, past = false) => {
    const client = item?.client;
    const name = client?.name || item?.appointment_username || "Danisan";
    const avatarUrl = getAvatarUrl(client?.profile_image || client?.avatar_url);
    return (
      <TouchableOpacity
        key={item.id}
        style={styles.appointmentCard}
        activeOpacity={0.85}
        onPress={() =>
          router.push({
            pathname: "/appointment/appointment-detail",
            params: { id: String(item.id) },
          })
        }
      >
        <View style={styles.appointmentLeft}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>{getInitials(name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.appointmentName}>{name}</Text>
            <View style={styles.inlineMeta}>
              <MaterialIcons name="schedule" size={14} color="#94A3B8" />
              <Text style={styles.appointmentMeta}>
                {formatTime(item.start_time)} - {formatTime(`${Number(String(item.start_time).slice(0, 2)) + 1}:00`)}
              </Text>
            </View>
            <Text style={styles.appointmentSub} numberOfLines={2}>
              {item?.note || (past ? "Tamamlanan seans" : "Planlanan seans")}
            </Text>
          </View>
        </View>
        <View style={[styles.badge, past ? styles.badgeMuted : styles.badgePrimary]}>
          <Text style={[styles.badgeText, past ? styles.badgeTextMuted : styles.badgeTextPrimary]}>
            {past ? "Tamamlandi" : "Detay"}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.headerWrap, { paddingTop: Math.max(insets.top, 8) }]}>
        <AppHeader
          title="Takvimim"
          showBack
          onBackPress={() => router.back()}
          rightContent={
            <AppHeader.IconButton
              icon={searchOpen ? "close-outline" : "search-outline"}
              onPress={() => {
                setSearchOpen((prev) => !prev);
                setSearchText("");
              }}
              color={searchOpen ? PRIMARY : "#334155"}
              chromeless
            />
          }
          backgroundColor="#FFFFFF"
        />

        {searchOpen ? (
          <View style={styles.searchWrap}>
            <SearchInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Danışan ara..."
              autoFocus
            />
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <SnakeLoader size="large" />
        </View>
      ) : searchOpen ? (
        <ScrollView contentContainerStyle={styles.content}>
          {filteredClients.length === 0 ? (
            <View style={styles.emptyWrap}>
              <MaterialIcons name="search-off" size={42} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>Danisan bulunamadi</Text>
            </View>
          ) : (
            filteredClients.map((client) => (
              <TouchableOpacity
                key={client.id}
                style={styles.clientCard}
                onPress={() => handleSearchClient(client)}
              >
                <View style={styles.clientAvatarWrap}>
                  <Text style={styles.clientAvatarText}>{getInitials(client.name)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.clientName}>{client.name || "Danisan"}</Text>
                  <Text style={styles.clientSub}>Takvimde goster</Text>
                </View>
                <MaterialIcons name="chevron-right" size={20} color="#CBD5E1" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.upcomingRow}
          >
            {upcomingAppointments.length === 0 ? (
              <View style={[styles.heroCard, { width: 320 }]}>
                <TurkishUppercaseText style={styles.heroEyebrow}>Yaklasan Randevu</TurkishUppercaseText>
                <Text style={styles.heroName}>Bugun planli seans yok</Text>
                <Text style={styles.heroMeta}>Takvimden saat durumlarini yonetebilirsin.</Text>
              </View>
            ) : (
              upcomingAppointments.map((item, index) => {
                const client = item?.client;
                const name = client?.name || "Danisan";
                return (
                  <View key={item.id} style={styles.heroCard}>
                    <View style={styles.heroTop}>
                      <TurkishUppercaseText style={styles.heroEyebrow}>Yaklasan Randevu</TurkishUppercaseText>
                      <View style={styles.heroChip}>
                        <TurkishUppercaseText style={styles.heroChipText}>{index === 0 ? "Siradaki" : `${index + 1}. seans`}</TurkishUppercaseText>
                      </View>
                    </View>
                    <Text style={styles.heroName}>{name}</Text>
                    <Text style={styles.heroMeta}>
                      {formatHumanDate(item.date)} · {formatTime(item.start_time)}
                    </Text>
                    <TouchableOpacity
                      style={styles.heroButton}
                      onPress={() =>
                        router.push({
                          pathname: "/appointment/appointment-detail",
                          params: { id: String(item.id) },
                        })
                      }
                    >
                      <Text style={styles.heroButtonText}>Randevuya Git</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </ScrollView>

          <View style={styles.calendarCard}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() =>
                  setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
                }
              >
                <MaterialIcons name="chevron-left" size={24} color="#94A3B8" />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {MONTHS[currentMonth.getMonth()]} {currentMonth.getFullYear()}
              </Text>
              <TouchableOpacity
                style={styles.calendarArrow}
                onPress={() =>
                  setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
                }
              >
                <MaterialIcons name="chevron-right" size={24} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekHeaderRow}>
              {DAYS.map((day) => (
                <View key={day} style={styles.weekHeaderItem}>
                  <Text style={styles.weekHeaderText}>{day}</Text>
                </View>
              ))}
            </View>

            <View style={styles.monthGrid}>
              {monthDays.map((item) => {
                const isSelected = item.key === selectedDateKey;
                const isToday = item.key === todayKey;
                const indicators = monthIndicators[item.key];
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={styles.dayCell}
                    disabled={!item.currentMonth}
                    onPress={() => {
                      setSelectedDate(item.date);
                      if (
                        item.date.getMonth() !== currentMonth.getMonth() ||
                        item.date.getFullYear() !== currentMonth.getFullYear()
                      ) {
                        setCurrentMonth(new Date(item.date.getFullYear(), item.date.getMonth(), 1));
                      }
                    }}
                  >
                    <View style={[styles.dayBadge, isSelected && styles.dayBadgeActive]}>
                      <Text
                        style={[
                          styles.dayNumber,
                          !item.currentMonth && styles.dayNumberMuted,
                          isToday && styles.dayNumberToday,
                          isSelected && styles.dayNumberActive,
                        ]}
                      >
                        {item.date.getDate()}
                      </Text>
                    </View>
                    {indicators?.appointments ? <View style={styles.dayDot} /> : null}
                    {!indicators?.appointments && indicators?.slots ? <View style={styles.dayDotMuted} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>
              {selectedDateIsPast ? "Gecmis Seanslar" : `Randevular (${selectedDate.getDate()} ${MONTHS[selectedDate.getMonth()]})`}
            </Text>
            <View style={styles.sectionHeadActions}>
              <Text style={styles.sectionCount}>
                {selectedDateIsPast ? `${pastAppointments.length} kayit` : `${futureAppointments.length} randevu`}
              </Text>
              <TouchableOpacity style={styles.fillHoursBtn} onPress={() => openSlotModal()}>
                <MaterialIcons name="edit-calendar" size={14} color={PRIMARY} />
                <Text style={styles.fillHoursBtnText}>Saat Doldur</Text>
              </TouchableOpacity>
            </View>
          </View>

          {selectedDateIsPast ? (
            pastAppointments.length > 0 ? (
              pastAppointments.map((item) => renderAppointmentCard(item, true))
            ) : (
              <View style={styles.emptyCard}>
                <MaterialIcons name="history-toggle-off" size={36} color="#CBD5E1" />
                <Text style={styles.emptyText}>Bu tarihte tamamlanmis seans yok.</Text>
              </View>
            )
          ) : futureAppointments.length > 0 ? (
            futureAppointments.map((item) => renderAppointmentCard(item))
          ) : (
            <View style={styles.emptyCard}>
              <MaterialIcons name="event-busy" size={36} color="#CBD5E1" />
              <Text style={styles.emptyText}>Bu tarihte planli randevu yok.</Text>
            </View>
          )}

          {!selectedDateIsPast ? (
            <>
              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Saat Yonetimi</Text>
                <Text style={styles.sectionCount}>Takvim slotlari</Text>
              </View>

              <View style={styles.hoursWrap}>
                {HOURS.map((hour) => {
                  const appointment = futureAppointments.find(
                    (item) => Number(String(item.start_time).slice(0, 2)) === hour
                  );
                  const slot = daySlots.find((item) => Number(item.hour) === hour);
                  const meta = appointment
                    ? STATUS_META.appointment
                    : STATUS_META[slot?.status || "available"];
                  const title = appointment
                    ? appointment?.client?.name || appointment?.appointment_username || "Randevu"
                    : slot?.client_name || slot?.note || meta.label;

                  return (
                    <TouchableOpacity
                      key={hour}
                      style={styles.hourCard}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (appointment) {
                          router.push({
                            pathname: "/appointment/appointment-detail",
                            params: { id: String(appointment.id) },
                          });
                          return;
                        }
                        openSlotModal(hour);
                      }}
                    >
                      <View style={[styles.hourIconWrap, { backgroundColor: meta.bg }]}>
                        <MaterialIcons name={meta.icon} size={18} color={meta.color} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.hourLabel}>{String(hour).padStart(2, "0")}:00</Text>
                        <Text style={styles.hourValue} numberOfLines={1}>
                          {title}
                        </Text>
                      </View>
                      <View style={[styles.hourStatus, { backgroundColor: meta.bg }]}>
                        <Text style={[styles.hourStatusText, { color: meta.color }]}>{meta.label}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}

      <Modal
        visible={slotModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSlotModalVisible(false)}
       avoidKeyboard>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
            <Text style={styles.modalTitle}>
              {selectedDate.getDate()} {MONTHS[selectedDate.getMonth()]} · {String(slotStartHour).padStart(2, "0")}:00 - {String(slotEndHour).padStart(2, "0")}:00
            </Text>

            <TurkishUppercaseText style={styles.modalLabel}>Saat Araligi</TurkishUppercaseText>
            <View style={styles.rangeRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rangeScroll}>
                {HOURS.map((hour) => {
                  const active = slotStartHour === hour;
                  return (
                    <TouchableOpacity
                      key={`start-${hour}`}
                      style={[styles.rangeChip, active && styles.rangeChipActive]}
                      onPress={() => {
                        setSlotStartHour(hour);
                        if (slotEndHour <= hour) setSlotEndHour(Math.min(hour + 1, 23));
                      }}
                    >
                      <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>
                        {String(hour).padStart(2, "0")}:00
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rangeScroll}>
                {END_HOURS.filter((hour) => hour > slotStartHour).map((hour) => {
                  const active = slotEndHour === hour;
                  return (
                    <TouchableOpacity
                      key={`end-${hour}`}
                      style={[styles.rangeChip, active && styles.rangeChipActive]}
                      onPress={() => setSlotEndHour(hour)}
                    >
                      <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>
                        {String(hour).padStart(2, "0")}:00
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            <TurkishUppercaseText style={styles.modalLabel}>Durum</TurkishUppercaseText>
            <View style={styles.statusOptions}>
              {["available", "unavailable", "busy", "off"].map((status) => {
                const active = slotStatus === status;
                const meta = STATUS_META[status];
                return (
                  <TouchableOpacity
                    key={status}
                    style={[styles.statusOption, active && { backgroundColor: meta.bg, borderColor: meta.color }]}
                    onPress={() => setSlotStatus(status)}
                  >
                    <MaterialIcons name={meta.icon} size={15} color={active ? meta.color : "#94A3B8"} />
                    <Text style={[styles.statusOptionText, active && { color: meta.color }]}>{meta.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {slotStatus === "busy" ? (
              <TextInput
                value={slotClientName}
                onChangeText={setSlotClientName}
                placeholder="Isim Soyisim"
                placeholderTextColor="#94A3B8"
                style={formFieldStyle(styles.modalInput, false)}
              />
            ) : null}

            <TextInput
              value={slotNote}
              onChangeText={setSlotNote}
              placeholder="Not (opsiyonel)"
              placeholderTextColor="#94A3B8"
              style={formFieldStyle([styles.modalInput, styles.modalTextarea], true)}
              multiline
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setSlotModalVisible(false)}>
                <Text style={styles.modalCancelText}>Iptal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSave, savingSlot && { opacity: 0.7 }]}
                disabled={savingSlot}
                onPress={saveSlot}
              >
                <Text style={styles.modalSaveText}>{savingSlot ? "Kaydediliyor..." : "Kaydet"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <AppAlert
        visible={alert.visible}
        title={alert.title}
        message={alert.message}
        onClose={() => setAlert({ visible: false, title: "", message: "" })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  headerWrap: {
    backgroundColor: BG,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnActive: {
    backgroundColor: `${PRIMARY}12`,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  loaderWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    paddingBottom: 40,
    paddingHorizontal: 16,
  },
  upcomingRow: {
    gap: 10,
    paddingTop: 8,
    paddingBottom: 4,
  },
  heroCard: {
    width: 320,
    backgroundColor: PRIMARY,
    borderRadius: 20,
    padding: 16,
    shadowColor: PRIMARY,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
    marginRight: 10,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: "800",
    color: "rgba(255,255,255,0.9)",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  heroChip: {
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  heroChipText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#fff",
    textTransform: "uppercase",
  },
  heroName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
  },
  heroMeta: {
    marginTop: 4,
    fontSize: 12,
    color: "rgba(255,255,255,0.82)",
  },
  heroButton: {
    marginTop: 14,
    alignSelf: "flex-start",
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  heroButtonText: {
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
  },
  calendarCard: {
    marginTop: 10,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  calendarArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  weekHeaderRow: {
    flexDirection: "row",
    marginBottom: 4,
  },
  weekHeaderItem: {
    width: `${100 / 7}%`,
    alignItems: "center",
    paddingBottom: 8,
  },
  weekHeaderText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
  },
  monthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCell: {
    width: `${100 / 7}%`,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
  dayBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  dayBadgeActive: {
    backgroundColor: PRIMARY,
    shadowColor: PRIMARY,
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
  },
  dayNumberMuted: {
    color: "#CBD5E1",
  },
  dayNumberToday: {
    fontWeight: "800",
  },
  dayNumberActive: {
    color: "#fff",
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: PRIMARY,
    marginTop: 2,
  },
  dayDotMuted: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#94A3B8",
    marginTop: 2,
  },
  sectionHead: {
    marginTop: 24,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionHeadActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "700",
    color: PRIMARY,
  },
  fillHoursBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: `${PRIMARY}12`,
  },
  fillHoursBtnText: {
    fontSize: 11,
    fontWeight: "800",
    color: PRIMARY,
  },
  appointmentCard: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  appointmentLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  avatarFallback: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 16,
    fontWeight: "800",
    color: PRIMARY,
  },
  appointmentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  inlineMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  appointmentMeta: {
    fontSize: 13,
    fontWeight: "600",
    color: "#94A3B8",
  },
  appointmentSub: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 17,
    color: "#64748B",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgePrimary: {
    backgroundColor: `${PRIMARY}14`,
  },
  badgeMuted: {
    backgroundColor: "#F1F5F9",
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "800",
  },
  badgeTextPrimary: {
    color: PRIMARY,
  },
  badgeTextMuted: {
    color: "#64748B",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 32,
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
   ...EMPTY_LAYOUT },
  emptyWrap: {
    alignItems: "center",
    paddingTop: 80,
   ...EMPTY_LAYOUT },
  emptyTitle: {
    marginTop: 12,
    fontSize: 15,
    fontWeight: "700",
    color: "#94A3B8",
   ...EMPTY_TITLE },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "700",
    color: "#94A3B8",
   ...EMPTY_DESCRIPTION },
  hoursWrap: {
    gap: 10,
  },
  hourCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  hourIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  hourLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  hourValue: {
    marginTop: 3,
    fontSize: 12,
    color: "#64748B",
  },
  hourStatus: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
  },
  hourStatusText: {
    fontSize: 11,
    fontWeight: "800",
  },
  clientCard: {
    marginTop: 8,
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },
  clientAvatarWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: `${PRIMARY}18`,
    alignItems: "center",
    justifyContent: "center",
  },
  clientAvatarText: {
    fontSize: 16,
    fontWeight: "800",
    color: PRIMARY,
  },
  clientName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  clientSub: {
    marginTop: 2,
    fontSize: 12,
    color: "#94A3B8",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0, alignItems: "stretch",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 18,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 14,
  },
  modalLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#64748B",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  rangeRow: {
    gap: 8,
    marginBottom: 14,
  },
  rangeScroll: {
    gap: 8,
    paddingRight: 12,
  },
  rangeChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  rangeChipActive: {
    backgroundColor: `${PRIMARY}12`,
    borderColor: PRIMARY,
  },
  rangeChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  rangeChipTextActive: {
    color: PRIMARY,
  },
  statusOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  statusOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  statusOptionText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#64748B",
  },
  modalInput: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: "#0F172A",
    marginBottom: 10,
  },
  modalTextarea: {
    minHeight: 90,
    textAlignVertical: "top",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  modalCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#64748B",
  },
  modalSave: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: PRIMARY,
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
});
