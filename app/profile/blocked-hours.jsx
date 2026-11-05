import { EMPTY_LAYOUT, EMPTY_TITLE, EMPTY_DESCRIPTION } from "../src/theme/emptyState";
import { MaterialIcons } from "@expo/vector-icons";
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

export default function BlockedHoursScreen() {
  const { data: profile } = useProfileQuery();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [dayKey, setDayKey] = useState("monday");
  const [startHour, setStartHour] = useState(12);
  const [endHour, setEndHour] = useState(13);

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

  const groupedRanges = useMemo(() => {
    if (!settings) return [];
    return WEEK_DAYS.map((day) => ({
      ...day,
      ranges: settings.blockedRanges.filter((item) => item.dayKey === day.key),
    })).filter((day) => day.ranges.length > 0);
  }, [settings]);

  const addRange = () => {
    setSettings((prev) => ({
      ...prev,
      blockedRanges: [
        ...prev.blockedRanges,
        {
          id: `${dayKey}-${startHour}-${endHour}-${Date.now()}`,
          dayKey,
          startHour,
          endHour,
          note: "",
        },
      ],
    }));
    setEditorOpen(false);
  };

  const removeRange = (id) => {
    setSettings((prev) => ({
      ...prev,
      blockedRanges: prev.blockedRanges.filter((item) => item.id !== id),
    }));
  };

  const save = async () => {
    if (!settings || saving) return;
    setSaving(true);
    const result = await persistPsychologistSettings({ profile, settings });
    queryClient.setQueryData(queryKeys.profile(), result.profile);
    if (!result.localOnly) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
    }
    setSaving(false);
    Alert.alert("Kaydedildi", result.localOnly ? "Bloklu saatler bu cihazda kaydedildi." : "Otomatik dolu saatlerin güncellendi.");
  };

  if (!settings) {
    return <SettingsPage title="Otomatik Dolu Saatler" />;
  }

  return (
    <SettingsPage
      title="Otomatik Dolu Saatler"
      rightIcon="add"
      onRightPress={() => setEditorOpen(true)}
    >
      <SectionCard style={styles.hero}>
        <Text style={sharedStyles.title}>Randevuya kapalı aralıklar</Text>
        <Text style={sharedStyles.sub}>
          Öğle arası veya özel bloklar tanımla. Seçtiğin aralıklarda danışanlar randevu alamaz.
        </Text>
      </SectionCard>

      {groupedRanges.length === 0 ? (
        <SectionCard style={styles.emptyCard}>
          <MaterialIcons name="event-busy" size={26} color={PRIMARY} />
          <Text style={styles.emptyTitle}>Henüz bloklu saat eklenmedi</Text>
          <Text style={styles.emptyText}>Sağ alttaki artı ile bir saat aralığı ekleyebilirsin.</Text>
        </SectionCard>
      ) : (
        groupedRanges.map((day) => (
          <SectionCard key={day.key} style={styles.groupCard}>
            <Text style={styles.groupTitle}>{day.label}</Text>
            {day.ranges.map((range, index) => (
              <View key={range.id}>
                <View style={styles.rangeRow}>
                  <View>
                    <Text style={styles.rangeLabel}>
                      {formatHour(range.startHour)} - {formatHour(range.endHour)}
                    </Text>
                    <Text style={styles.rangeSub}>Randevuya kapalı</Text>
                  </View>
                  <TouchableOpacity style={styles.removeBtn} onPress={() => removeRange(range.id)}>
                    <MaterialIcons name="delete-outline" size={18} color="#EF4444" />
                  </TouchableOpacity>
                </View>
                {index < day.ranges.length - 1 ? <View style={styles.divider} /> : null}
              </View>
            ))}
          </SectionCard>
        ))
      )}

      <TouchableOpacity
        style={[sharedStyles.button, styles.saveButton, saving && styles.disabledBtn]}
        disabled={saving}
        onPress={save}
      >
        <Text style={sharedStyles.buttonText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
      </TouchableOpacity>

      <Modal visible={editorOpen} transparent animationType="slide" onRequestClose={() => setEditorOpen(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />
            <Text style={styles.modalTitle}>Saat aralığı ekle</Text>

            <Text style={styles.modalLabel}>Gün</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowScroll}>
              {WEEK_DAYS.map((day) => {
                const active = dayKey === day.key;
                return (
                  <TouchableOpacity
                    key={day.key}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setDayKey(day.key)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{day.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.modalLabel}>Başlangıç</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowScroll}>
              {HOUR_OPTIONS.map((hour) => {
                const active = startHour === hour;
                return (
                  <TouchableOpacity
                    key={`start-${hour}`}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setStartHour(hour);
                      if (endHour <= hour) setEndHour(Math.min(hour + 1, 24));
                    }}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{formatHour(hour)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.modalLabel}>Bitiş</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rowScroll}>
              {END_HOUR_OPTIONS.filter((hour) => hour > startHour).map((hour) => {
                const active = endHour === hour;
                return (
                  <TouchableOpacity
                    key={`end-${hour}`}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setEndHour(hour)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{formatHour(hour)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditorOpen(false)}>
                <Text style={styles.cancelText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.addBtn} onPress={addRange}>
                <Text style={styles.addText}>Ekle</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8, marginBottom: 16 },
  emptyCard: { alignItems: "center", gap: 8, marginBottom: 16 , ...EMPTY_LAYOUT },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: "#0F172A" , ...EMPTY_TITLE },
  emptyText: { fontSize: 13, lineHeight: 20, color: "#64748B", textAlign: "center" , ...EMPTY_DESCRIPTION },
  groupCard: { marginBottom: 12 },
  groupTitle: { fontSize: 15, fontWeight: "800", color: "#0F172A", marginBottom: 12 },
  rangeRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rangeLabel: { fontSize: 14, fontWeight: "800", color: "#0F172A" },
  rangeSub: { marginTop: 4, fontSize: 12, color: "#64748B", fontWeight: "600" },
  removeBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    justifyContent: "center",
  },
  divider: { height: 1, backgroundColor: "#EEF2F7" },
  disabledBtn: { opacity: 0.7 },
  saveButton: { marginTop: 8 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    padding: 0,

    paddingHorizontal: 0, paddingBottom: 0, alignItems: "stretch",
  },
  modalCard: { backgroundColor: "#FFFFFF", borderRadius: 0, padding: 18 ,
    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#0F172A", marginBottom: 14 },
  modalLabel: { fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 10 },
  rowScroll: { gap: 10, paddingBottom: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  chipActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  chipText: { color: "#475569", fontWeight: "700", fontSize: 13 },
  chipTextActive: { color: "#FFFFFF" },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 8 },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: "#475569", fontWeight: "800" },
  addBtn: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  addText: { color: "#FFFFFF", fontWeight: "800" },
});
