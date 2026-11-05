import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import Modal from "../components/AppModal";
import { SettingsPage, SectionCard, PRIMARY, sharedStyles } from "./_settingsShared";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import { queryKeys } from "../src/services/queryOptions";
import {
  END_HOUR_OPTIONS,
  getPsychologistSettingsFromProfile,
  HOUR_OPTIONS,
  persistPsychologistSettings,
  WEEK_DAYS,
} from "../src/lib/psychologistAvailability";

const formatHour = (hour) => `${String(hour).padStart(2, "0")}:00`;

export default function WorkingHoursScreen() {
  const { data: profile } = useProfileQuery();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editingDayKey, setEditingDayKey] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      const next = await getPsychologistSettingsFromProfile(profile || {});
      if (active) setSettings(next);
    })();
    return () => {
      active = false;
    };
  }, [profile]);

  const editingDay = useMemo(
    () => WEEK_DAYS.find((day) => day.key === editingDayKey) || null,
    [editingDayKey]
  );

  const updateHours = (dayKey, field, value) => {
    setSettings((prev) => {
      const current = prev.days[dayKey];
      const nextDay = {
        ...current,
        [field]: value,
      };
      if (field === "startHour" && nextDay.endHour <= value) {
        nextDay.endHour = Math.min(value + 1, 24);
      }
      if (field === "endHour" && value <= nextDay.startHour) {
        nextDay.startHour = Math.max(0, value - 1);
      }
      return {
        ...prev,
        days: {
          ...prev.days,
          [dayKey]: nextDay,
        },
      };
    });
  };

  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    const result = await persistPsychologistSettings({ profile, settings });
    queryClient.setQueryData(queryKeys.profile(), result.profile);
    if (!result.localOnly) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      await queryClient.invalidateQueries({ queryKey: ["psychologists"] });
    }
    setSaving(false);
    setEditingDayKey("");
    Alert.alert("Kaydedildi", result.localOnly ? "Saatler bu cihazda kaydedildi." : "Çalışma saatlerin güncellendi.");
  };

  if (!settings) {
    return <SettingsPage title="Çalışma Saatlerim" />;
  }

  return (
    <SettingsPage title="Çalışma Saatlerim">
      <SectionCard style={styles.hero}>
        <Text style={sharedStyles.title}>Gün bazlı saat aralığı</Text>
        <Text style={sharedStyles.sub}>
          Her gün için başlangıç ve bitiş saatini tam saat olarak belirle. Kapalı günlerde bu bilgi yalnızca referans amaçlıdır.
        </Text>
      </SectionCard>

      <SectionCard style={styles.listCard}>
        {WEEK_DAYS.map((day, index) => {
          const item = settings.days[day.key];
          return (
            <View key={day.key}>
              <TouchableOpacity style={styles.row} activeOpacity={0.86} onPress={() => setEditingDayKey(day.key)}>
                <View>
                  <Text style={styles.dayLabel}>{day.label}</Text>
                  <Text style={styles.daySub}>{item.enabled ? "Çalışıyor" : "Kapalı gün"}</Text>
                </View>
                <View style={styles.valueWrap}>
                  <Text style={styles.valueText}>
                    {formatHour(item.startHour)} - {formatHour(item.endHour)}
                  </Text>
                </View>
              </TouchableOpacity>
              {index < WEEK_DAYS.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          );
        })}
      </SectionCard>

      <TouchableOpacity style={[sharedStyles.button, saving && styles.disabledBtn]} disabled={saving} onPress={save}>
        <Text style={sharedStyles.buttonText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
      </TouchableOpacity>

      <Modal visible={Boolean(editingDay)} transparent animationType="slide" onRequestClose={() => setEditingDayKey("")}>
        {editingDay ? (
          <View style={styles.overlay}>
            <View style={styles.modalCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
              <Text style={styles.modalTitle}>{editingDay.label}</Text>

              <Text style={styles.modalLabel}>Başlangıç</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {HOUR_OPTIONS.map((hour) => {
                  const active = settings.days[editingDay.key].startHour === hour;
                  return (
                    <TouchableOpacity
                      key={`start-${hour}`}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => updateHours(editingDay.key, "startHour", hour)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{formatHour(hour)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.modalLabel}>Bitiş</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {END_HOUR_OPTIONS.filter((hour) => hour > settings.days[editingDay.key].startHour).map((hour) => {
                  const active = settings.days[editingDay.key].endHour === hour;
                  return (
                    <TouchableOpacity
                      key={`end-${hour}`}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => updateHours(editingDay.key, "endHour", hour)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{formatHour(hour)}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <TouchableOpacity style={styles.closeBtn} onPress={() => setEditingDayKey("")}>
                <Text style={styles.closeBtnText}>Tamam</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </Modal>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8, marginBottom: 16 },
  listCard: { paddingVertical: 4, marginBottom: 16 },
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  dayLabel: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  daySub: { marginTop: 4, fontSize: 12, color: "#64748B", fontWeight: "600" },
  valueWrap: {
    borderRadius: 14,
    backgroundColor: "#FFF4ED",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  valueText: { color: PRIMARY, fontWeight: "800", fontSize: 13 },
  divider: { height: 1, backgroundColor: "#EEF2F7" },
  disabledBtn: { opacity: 0.7 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0, alignItems: "stretch",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 0,
    padding: 18,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A", marginBottom: 14 },
  modalLabel: { fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 10 },
  chipsRow: { gap: 10, paddingBottom: 10 },
  chip: {
    minWidth: 74,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
  },
  chipActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  chipText: { fontSize: 13, fontWeight: "700", color: "#475569" },
  chipTextActive: { color: "#FFFFFF" },
  closeBtn: {
    marginTop: 8,
    height: 48,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
});
