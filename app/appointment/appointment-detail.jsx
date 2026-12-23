import { EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { router, useLocalSearchParams } from "expo-router";
import * as Sharing from "expo-sharing";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppHeader from "../components/AppHeader";
import AppAlert from "../components/AppAlert";
import AppButton from "../components/AppButton";
import AvatarWithFallback from "../components/AvatarWithFallback";
import { API_CONFIG } from "../src/config/api";
import {
  getAppointmentJoinState,
  getAppointmentStart,
  getAppointmentTime,
} from "../src/lib/appointmentDateTime";
import apiClient from "../src/lib/apiClient";

const PRIMARY = "#A34A38";
const BG = "#FFFFFF";
const BORDER = "#E8ECF2";
const TEXT = "#172033";
const MUTED = "#667085";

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

const mergePersonSources = (...sources) =>
  sources.reduce((acc, item) => {
    if (!item || typeof item !== "object") return acc;
    return { ...acc, ...item, user: item?.user || acc?.user, owner: item?.owner || acc?.owner };
  }, {});

const formatDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const buildDateOptions = () => {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  return Array.from({ length: 21 }, (_, index) => {
    const value = new Date(base);
    value.setDate(base.getDate() + index + 1);
    return value;
  });
};

const formatRefund = (value) =>
  `${Number(value || 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} TL`;

const getRefundUiState = (appointment) => {
  const rawStatus = String(
    appointment?.refund_request_status || appointment?.refund_status || "none"
  ).toLowerCase();

  if (rawStatus.includes("reject")) {
    return {
      title: "İade Talebi Reddedildi",
      subtitle:
        appointment?.refund_reject_reason ||
        "İade talebin admin tarafından reddedildi.",
    };
  }

  if (rawStatus.includes("approved") || rawStatus.includes("refunded")) {
    return {
      title: "İade Onaylandı",
      subtitle:
        "İade talebin onaylandı. Ödeme sağlayıcısına iletildi ve bankana yansıyacaktır.",
    };
  }

  if (rawStatus.includes("pending")) {
    return {
      title: "İade Talebi Oluşturuldu",
      subtitle:
        "Talebin admine iletildi. Onaylandığında ödeme iade süreci başlatılacak.",
    };
  }

  return {
    title: "İade Süreci",
    subtitle:
      "İade durumunu profilindeki İptal Süreçlerim alanından takip edebilirsin.",
  };
};

const TimeBox = ({ value, label }) => (
  <View style={styles.timeBox}>
    <Text style={styles.timeValue}>{String(value).padStart(2, "0")}</Text>
    <Text style={styles.timeLabel}>{label}</Text>
  </View>
);

const InfoCard = ({ icon, label, value }) => (
  <View style={styles.infoCard}>
    <View style={styles.infoIcon}>
      <Ionicons name={icon} size={16} color={PRIMARY} />
    </View>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const DetailRow = ({ label, value }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const toIcsDate = (value) => {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  const hour = String(value.getUTCHours()).padStart(2, "0");
  const minute = String(value.getUTCMinutes()).padStart(2, "0");
  const second = String(value.getUTCSeconds()).padStart(2, "0");
  return `${year}${month}${day}T${hour}${minute}${second}Z`;
};

const escapeIcsText = (value) =>
  String(value || "")
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");

export default function AppointmentDetailScreen() {
  const { id } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [appointment, setAppointment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [alert, setAlert] = useState({ visible: false, title: "", message: "" });
  const [userId, setUserId] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [rescheduleVisible, setRescheduleVisible] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(buildDateOptions()[0]);
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [selectedHour, setSelectedHour] = useState(null);

  const showAlert = (title, message) => setAlert({ visible: true, title, message });

  const loadAppointment = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const { data } = await apiClient.get(`/appointments/${id}`);
      setAppointment(data || null);
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Randevu yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAppointment();
  }, [loadAppointment]);

  useEffect(() => {
    AsyncStorage.getItem("user").then((raw) => {
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.id) setUserId(parsed.id);
        if (parsed?.role) setUserRole(String(parsed.role));
      } catch {
        // ignore
      }
    });
  }, []);

  const start = useMemo(() => {
    return getAppointmentStart(appointment);
  }, [appointment]);

  const remaining = useMemo(() => {
    if (!start) return { days: 0, hours: 0, minutes: 0 };
    const diffMs = start.getTime() - new Date().getTime();
    const totalMin = Math.max(0, Math.floor(diffMs / 60000));
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const minutes = totalMin % 60;
    return { days, hours, minutes };
  }, [start]);

  const diffMinutes = useMemo(() => {
    if (!start) return 0;
    return Math.floor((start.getTime() - Date.now()) / 60000);
  }, [start]);

  const status = appointment?.status || "scheduled";
  const isCancelled = status === "cancelled";
  const isCompleted =
    status === "completed" ||
    status === "done" ||
    Boolean(
      appointment?.completed_at ||
        appointment?.completed_by_client_at ||
        appointment?.completed_by_psychologist_at
    );
  const joinState = useMemo(() => getAppointmentJoinState(appointment), [appointment]);
  const isJoinable = joinState.canJoin;
  const canChange = diffMinutes > 24 * 60 && !isCancelled && !isCompleted;
  // İptal kuralını sunucu belirler (danışan için son 24 saat kapalı)
  const canCancel =
    typeof appointment?.can_cancel === "boolean"
      ? appointment.can_cancel && diffMinutes >= 0 && !isCancelled && !isCompleted
      : canChange;

  const isPsychologist = userRole
    ? userRole === "psychologist"
    : Boolean(userId && appointment?.user_id === userId);

  const [confirming, setConfirming] = useState(false);
  const needsClientConfirmation =
    !isPsychologist &&
    !isCancelled &&
    Boolean(appointment?.completed_by_psychologist_at) &&
    !appointment?.completed_by_client_confirmed_at &&
    !appointment?.completed_by_client_at &&
    !appointment?.rating;

  const confirmCompletion = useCallback(async () => {
    if (confirming || !appointment?.id) return;
    setConfirming(true);
    try {
      await apiClient.post(`/appointments/${appointment.id}/confirm-completion`);
      router.push({
        pathname: "/appointment/rate",
        params: { appointment_id: String(appointment.id) },
      });
    } catch (err) {
      showAlert(
        "Hata",
        err?.response?.data?.message || "Seans onaylanamadı, tekrar dene.",
      );
    } finally {
      setConfirming(false);
    }
  }, [appointment?.id, confirming]);
  const other = isPsychologist
    ? mergePersonSources(appointment?.client_details, appointment?.client)
    : mergePersonSources(appointment?.psychologist_details, appointment?.psychologist);
  const name = getPersonName(other);
  const avatarUrl = getAvatarUrl(getPersonAvatarRaw(other));
  const appointmentTime = getAppointmentTime(appointment);
  const refundUi = getRefundUiState(appointment);
  const dateOptions = useMemo(() => buildDateOptions(), []);

  const fetchSlots = useCallback(async (date) => {
    if (!appointment?.psychologist?.id && !appointment?.user_id) return;
    const psychologistId = appointment?.psychologist?.id || appointment?.user_id;
    setRescheduleLoading(true);
    try {
      const dayKey = formatDateKey(date);
      const { data } = await apiClient.get(`/psychologists/${psychologistId}/slots`, {
        params: { start: dayKey, end: dayKey },
      });
      const items = Array.isArray(data) ? data.filter((item) => item?.status === "available") : [];
      setRescheduleSlots(items);
      setSelectedHour(items[0]?.hour ?? null);
    } catch {
      setRescheduleSlots([]);
      setSelectedHour(null);
    } finally {
      setRescheduleLoading(false);
    }
  }, [appointment?.psychologist?.id, appointment?.user_id]);

  useEffect(() => {
    if (!rescheduleVisible) return;
    fetchSlots(rescheduleDate);
  }, [fetchSlots, rescheduleDate, rescheduleVisible]);

  const openReschedule = () => {
    if (!canChange) {
      showAlert("Bilgi", "Randevu yalnızca seansa 24 saatten fazla zaman varken ertelenebilir.");
      return;
    }
    setRescheduleVisible(true);
  };

  const handleJoin = () => {
    if (isCancelled) {
      showAlert("Bilgi", "Bu randevu iptal edildi.");
      return;
    }
    if (isJoinable) {
      router.push({ pathname: "/appointment/appointmentroom", params: { appointment_id: String(id) } });
    } else {
      showAlert("Bilgi", joinState.message);
    }
  };

  const openOtherProfile = () => {
    if (!other?.id) return;
    router.push({
      pathname: "/appointment/detail",
      params: {
        id: String(other.id),
        role: String(other?.role || (isPsychologist ? "user" : "psychologist")),
        name: String(getPersonName(other) || ""),
        profile_image: String(getPersonAvatarRaw(other) || ""),
        avatar_url: String(getPersonAvatarRaw(other) || ""),
      },
    });
  };

  const handleAddToCalendar = async () => {
    if (!start) {
      showAlert("Bilgi", "Bu randevu için tarih veya saat bilgisi henüz hazır değil.");
      return;
    }

    try {
      const end = new Date(start.getTime() + 60 * 60000);
      const baseDir =
        Reflect.get(FileSystem, "cacheDirectory") ||
        Reflect.get(FileSystem, "documentDirectory") ||
        null;
      if (!baseDir) {
        showAlert("Bilgi", "Bu cihazda geçici takvim dosyası oluşturulamıyor.");
        return;
      }
      const fileUri = `${baseDir}duyona-appointment-${id}.ics`;
      const eventTitle = `${name} ile Duyona Seansı`;
      const description = appointment?.note || "Duyona üzerinden oluşturulan online seans randevusu.";
      const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Duyona//Appointment//TR",
        "BEGIN:VEVENT",
        `UID:duyona-appointment-${id}@duyona.app`,
        `DTSTAMP:${toIcsDate(new Date())}`,
        `DTSTART:${toIcsDate(start)}`,
        `DTEND:${toIcsDate(end)}`,
        `SUMMARY:${escapeIcsText(eventTitle)}`,
        `DESCRIPTION:${escapeIcsText(description)}`,
        "END:VEVENT",
        "END:VCALENDAR",
      ].join("\n");

      await FileSystem.writeAsStringAsync(fileUri, ics);

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        showAlert("Bilgi", "Bu cihazda takvim dosyası paylaşımı kullanılamıyor.");
        return;
      }

      await Sharing.shareAsync(fileUri, {
        mimeType: "text/calendar",
        dialogTitle: "Takvime Ekle",
        UTI: "public.ics",
      });
    } catch (err) {
      showAlert("Hata", err?.message || "Takvim dosyası oluşturulamadı.");
    }
  };

  const confirmCancel = () => {
    if (!canCancel) {
      showAlert("Bilgi", "Seansa 24 saatten az kaldıysa veya seans başladıysa randevu iptal edilemez.");
      return;
    }

    Alert.alert(
      "Randevuyu İptal Et",
      "Bu işlemden sonra seansa ödediğin toplam tutar iade sürecine alınacak. İptal etmek istediğine emin misin?",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: "İptal Et",
          style: "destructive",
          onPress: async () => {
            setActionLoading(true);
            try {
              const { data } = await apiClient.post(`/appointments/${id}/cancel`, {
                reason: "Kullanıcı tarafından iptal edildi.",
              });
              setAppointment(data?.appointment || appointment);
              showAlert(
                "Randevu İptal Edildi",
                `İade talebi oluşturuldu. Tutar: ${formatRefund(data?.refund_amount)}`
              );
            } catch (err) {
              showAlert("Hata", err?.response?.data?.message || "Randevu iptal edilemedi.");
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const submitReschedule = async () => {
    if (selectedHour === null || selectedHour === undefined) {
      showAlert("Bilgi", "Lütfen uygun bir saat seç.");
      return;
    }

    setActionLoading(true);
    try {
      await apiClient.post(`/appointments/${id}/reschedule`, {
        date: formatDateKey(rescheduleDate),
        hour: selectedHour,
      });
      setRescheduleVisible(false);
      await loadAppointment();
      showAlert("Başarılı", "Randevu yeni tarihine ertelendi.");
    } catch (err) {
      showAlert("Hata", err?.response?.data?.message || "Randevu ertelenemedi.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={PRIMARY} />
      </View>
    );
  }

  if (!appointment) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Randevu bulunamadı.</Text>
        <AppButton title="Geri" variant="primary" size="md" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) }]}>
        <AppHeader
          title="Online Randevu Detayları"
          showBack
          onBackPress={() => router.back()}
          backgroundColor={BG}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <TouchableOpacity activeOpacity={0.88} onPress={openOtherProfile} style={styles.profileTapWrap}>
              <View style={styles.avatarWrap}>
                <AvatarWithFallback uri={avatarUrl} label={name} style={styles.avatar} />
                <View style={styles.statusDot} />
              </View>
              <Text style={styles.name}>{name}</Text>
            </TouchableOpacity>
          <Text style={styles.roleText}>
            {isCancelled
              ? "İptal Edilen Randevu"
              : needsClientConfirmation
                ? "Onayını Bekliyor"
                : isCompleted
                  ? "Seans Tamamlandı"
                  : "Uzman Klinik Psikolog"}
          </Text>
          <View style={[styles.pill, (isCancelled || isCompleted) && styles.cancelledPill]}>
            <Ionicons
              name={isCancelled ? "close-circle" : isCompleted ? "checkmark-circle" : "videocam"}
              size={14}
              color={isCancelled ? "#DC2626" : isCompleted ? "#166534" : PRIMARY}
            />
            <Text style={[styles.pillText, (isCancelled || isCompleted) && styles.cancelledPillText]}>
              {isCancelled
                ? "Randevu İptal Edildi"
                : needsClientConfirmation
                  ? "Seansı onaylaman bekleniyor"
                : isCompleted
                  ? "Seans tamamlandı"
                : joinState.reason === "expired"
                  ? "Randevu saati geçti"
                  : joinState.reason === "too_early"
                    ? "Bağlantı 1 saat kala açılır"
                    : "Platform içi Güvenli Görüşme"}
            </Text>
          </View>
        </View>

        {!isCancelled ? (
          <>
            <View style={styles.countdownCard}>
              <Text style={styles.countdownTitle}>SEANSA KALAN SÜRE</Text>
              <View style={styles.countdownRow}>
                <TimeBox value={remaining.days} label="GÜN" />
                <Text style={styles.colon}>:</Text>
                <TimeBox value={remaining.hours} label="SAAT" />
                <Text style={styles.colon}>:</Text>
                <TimeBox value={remaining.minutes} label="DAKİKA" />
              </View>
            </View>

            {needsClientConfirmation ? (
              <View style={styles.confirmCard}>
                <Text style={styles.confirmTitle}>Psikolog seansı tamamladı</Text>
                <Text style={styles.confirmSub}>
                  Görüşme gerçekleştiyse onayla; bir sorun olduysa destek ile
                  iletişime geç. Onaylamazsan seans 3 gün sonra otomatik
                  onaylanır.
                </Text>
                <AppButton
                  title={confirming ? "Onaylanıyor..." : "Onayla ve Değerlendir"}
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={confirming}
                  iconLeft={<Ionicons name="checkmark-circle" />}
                  style={styles.joinButton}
                  onPress={confirmCompletion}
                />
              </View>
            ) : (
              <AppButton
                title={isCompleted ? "Seans Tamamlandı" : "Seansa Bağlan"}
                variant="primary"
                size="lg"
                fullWidth
                disabled={isCompleted || !isJoinable}
                iconLeft={
                  <Ionicons
                    name={isCompleted ? "checkmark-circle" : "videocam"}
                  />
                }
                style={styles.joinButton}
                onPress={handleJoin}
              />
            )}
          </>
        ) : (
          <View style={styles.refundCard}>
            <Text style={styles.refundTitle}>{refundUi.title}</Text>
            <Text style={styles.refundAmount}>
              {formatRefund(appointment?.refund_amount || 0)}
            </Text>
            <Text style={styles.refundSub}>
              {refundUi.subtitle}
            </Text>
          </View>
        )}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Randevu Bilgileri</Text>
          <View style={styles.infoRow}>
            <InfoCard
              icon="calendar-outline"
              label="Tarih"
              value={start?.toLocaleDateString("tr-TR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              }) || "-"}
            />
            <InfoCard
              icon="time-outline"
              label="Saat"
              value={appointmentTime ? `${appointmentTime} - ${String((start?.getHours() || 0) + 1).padStart(2, "0")}:00` : "-"}
            />
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Seans Notlarınız</Text>
          <View style={styles.noteBox}>
            <Text style={styles.noteText}>{appointment?.note || "Seans notu eklenmedi."}</Text>
          </View>
        </View>

        {!isCancelled && !isCompleted ? (
          <View style={styles.sectionCard}>
            <View style={styles.policyCard}>
              <Text style={styles.policyTitle}>İptal ve Erteleme Kuralı</Text>
              <Text style={styles.policyText}>
                Randevunu, seansa 24 saatten fazla zaman varken iptal edebilir veya
                erteleyebilirsin. İptal edildiğinde ödenen tutarın tamamı iade edilir.
              </Text>
            </View>
          </View>
        ) : null}

        {!isCancelled && !isCompleted ? (
          <View style={styles.actionGroup}>
            <AppButton
              title="Takvime Ekle"
              variant="soft"
              size="md"
              fullWidth
              iconLeft={<Ionicons name="calendar-outline" />}
              onPress={handleAddToCalendar}
            />
            <AppButton
              title="Randevuyu Ertele"
              variant="outline"
              size="md"
              fullWidth
              disabled={actionLoading}
              iconLeft={<Ionicons name="calendar" />}
              onPress={openReschedule}
            />
            <AppButton
              title="Randevuyu İptal Et"
              variant="danger"
              size="md"
              fullWidth
              loading={actionLoading}
              onPress={confirmCancel}
            />
          </View>
        ) : null}

        {isPsychologist && !isCompleted ? (
          <View style={styles.sectionCard}>
            <Text style={styles.detailTitle}>Danışan Bilgileri</Text>
            <DetailRow label="İsim" value={appointment?.client_details?.name || "-"} />
            <DetailRow
              label="Yaş"
              value={appointment?.client_details?.age ? String(appointment.client_details.age) : "-"}
            />
            <DetailRow label="Cinsiyet" value={appointment?.client_details?.gender || "-"} />
            <DetailRow label="Kategori" value={appointment?.client_details?.category || "-"} />
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={rescheduleVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRescheduleVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setRescheduleVisible(false)} />
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 12 },
            ]}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Randevuyu Ertele</Text>
            <Text style={styles.sheetSub}>Uygun bir gün ve saat seç.</Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
              {dateOptions.map((date) => {
                const selected = formatDateKey(date) === formatDateKey(rescheduleDate);
                return (
                  <TouchableOpacity
                    key={date.toISOString()}
                    style={[styles.dateChip, selected && styles.dateChipActive]}
                    onPress={() => setRescheduleDate(date)}
                  >
                    <Text style={[styles.dateChipDay, selected && styles.dateChipDayActive]}>
                      {date.toLocaleDateString("tr-TR", { weekday: "short" }).toLocaleUpperCase("tr-TR")}
                    </Text>
                    <Text style={[styles.dateChipValue, selected && styles.dateChipValueActive]}>
                      {date.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.slotTitle}>Uygun Saatler</Text>
            {rescheduleLoading ? (
              <ActivityIndicator color={PRIMARY} style={{ marginTop: 16 }} />
            ) : rescheduleSlots.length === 0 ? (
              <Text style={styles.noSlotsText}>Bu gün için uygun saat bulunamadı.</Text>
            ) : (
              <View style={styles.slotGrid}>
                {rescheduleSlots.map((slot) => {
                  const selected = selectedHour === slot.hour;
                  return (
                    <TouchableOpacity
                      key={`${slot.date}-${slot.hour}`}
                      style={[styles.slotChip, selected && styles.slotChipActive]}
                      onPress={() => setSelectedHour(slot.hour)}
                    >
                      <Text style={[styles.slotChipText, selected && styles.slotChipTextActive]}>
                        {String(slot.hour).padStart(2, "0")}:00
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <AppButton
              title="Yeni Tarihi Kaydet"
              variant="primary"
              size="md"
              fullWidth
              loading={actionLoading}
              disabled={selectedHour === null}
              onPress={submitReschedule}
            />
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
  container: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG, padding: 24 },
  emptyText: { color: "#475569", fontSize: 14, marginBottom: 16 , ...EMPTY_DESCRIPTION },
  header: {
    backgroundColor: BG,
  },
  content: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 42 },
  hero: {
    alignItems: "center",
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 18,
  },
  profileTapWrap: {
    alignItems: "center",
  },
  avatarWrap: {
    width: 104,
    height: 104,
    borderRadius: 52,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    marginBottom: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },
  avatar: { width: "100%", height: "100%" },
  statusDot: {
    position: "absolute",
    right: 6,
    bottom: 6,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#22c55e",
    borderWidth: 2,
    borderColor: "#fff",
  },
  name: { fontSize: 22, fontFamily: "Roboto-Bold", color: TEXT, textAlign: "center" },
  roleText: { marginTop: 4, color: PRIMARY, fontSize: 13, fontFamily: "Roboto-Medium", textAlign: "center" },
  pill: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF2EB",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillText: { fontSize: 12, color: PRIMARY, fontFamily: "Roboto-Bold" },
  cancelledPill: { backgroundColor: "#FEE2E2" },
  cancelledPillText: { color: "#DC2626" },
  countdownCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 18,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  countdownTitle: {
    fontSize: 11,
    color: MUTED,
    fontFamily: "Roboto-Bold",
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  countdownRow: { flexDirection: "row", alignItems: "center" },
  colon: { fontSize: 22, fontFamily: "Roboto-Bold", color: "#EBC5B4", marginHorizontal: 8 },
  timeBox: { alignItems: "center", minWidth: 62 },
  timeValue: { fontSize: 22, fontFamily: "Roboto-Bold", color: PRIMARY },
  timeLabel: { fontSize: 10, color: MUTED, fontFamily: "Roboto-Bold", marginTop: 4 },
  refundCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#F3D7D0",
    marginBottom: 18,
  },
  refundTitle: { fontSize: 15, color: "#7C2D12", fontFamily: "Roboto-Bold", marginBottom: 8 },
  refundAmount: { fontSize: 26, color: PRIMARY, fontFamily: "Roboto-Bold", marginBottom: 8 },
  refundSub: { fontSize: 13, color: "#7C5B52", lineHeight: 20 },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 18,
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 16, fontFamily: "Roboto-Bold", color: TEXT, marginBottom: 12 },
  infoRow: { flexDirection: "row", gap: 12 },
  infoCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: "#FFF2EB",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  infoLabel: { fontSize: 10, color: MUTED, fontFamily: "Roboto-Bold" },
  infoValue: { fontSize: 13, color: TEXT, fontFamily: "Roboto-Bold", marginTop: 4 },
  noteBox: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: BORDER,
  },
  noteText: { color: MUTED, fontSize: 13, lineHeight: 20 },
  policyCard: {
    backgroundColor: "#FFF7ED",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  policyTitle: { fontSize: 13, color: "#9A3412", fontFamily: "Roboto-Bold", marginBottom: 6 },
  policyText: { fontSize: 12, color: "#9A3412", lineHeight: 18 },
  actionGroup: {
    gap: 10,
    marginBottom: 14,
  },
  joinButton: {
    marginBottom: 14,
  },
  confirmCard: {
    backgroundColor: "#FFF8F6",
    borderWidth: 1,
    borderColor: "#F0D9D3",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  confirmTitle: {
    fontSize: 15,
    fontFamily: "Roboto-Bold",
    color: TEXT,
    marginBottom: 6,
  },
  confirmSub: {
    fontSize: 13,
    lineHeight: 19,
    color: MUTED,
    marginBottom: 14,
  },
  detailTitle: { fontSize: 16, fontFamily: "Roboto-Bold", color: TEXT, marginBottom: 10 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 9 },
  detailLabel: { fontSize: 13, color: MUTED },
  detailValue: { fontSize: 13, color: TEXT, fontFamily: "Roboto-Bold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.35)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 58,
    height: 5,
    borderRadius: 99,
    backgroundColor: "#E2E8F0",
    marginBottom: 16,
  },
  sheetTitle: { fontSize: 18, color: "#0F172A", fontWeight: "800" },
  sheetSub: { marginTop: 6, marginBottom: 16, fontSize: 13, color: "#64748B" },
  dateRow: { gap: 10, paddingBottom: 6 },
  dateChip: {
    width: 72,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  dateChipActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  dateChipDay: { fontSize: 11, color: "#94A3B8", fontWeight: "700" },
  dateChipDayActive: { color: "#FDECE7" },
  dateChipValue: { marginTop: 4, fontSize: 22, color: "#0F172A", fontWeight: "800" },
  dateChipValueActive: { color: "#fff" },
  slotTitle: { marginTop: 20, marginBottom: 12, fontSize: 14, color: "#0F172A", fontWeight: "800" },
  noSlotsText: { color: "#94A3B8", fontSize: 13, marginBottom: 20 },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  slotChip: {
    minWidth: 86,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  slotChipActive: { backgroundColor: "#FFF2EB", borderColor: "#F0B89D" },
  slotChipText: { color: "#475569", fontWeight: "700" },
  slotChipTextActive: { color: PRIMARY },
  primarySheetButton: {
    marginTop: 24,
    minHeight: 54,
    borderRadius: 18,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  primarySheetButtonText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
