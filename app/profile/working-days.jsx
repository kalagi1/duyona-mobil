import { useEffect, useState } from "react";
import { StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SettingsPage, SectionCard, PRIMARY, sharedStyles } from "./_settingsShared";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import { queryKeys } from "../src/services/queryOptions";
import {
  getPsychologistSettingsFromProfile,
  persistPsychologistSettings,
  WEEK_DAYS,
} from "../src/lib/psychologistAvailability";

export default function WorkingDaysScreen() {
  const { data: profile } = useProfileQuery();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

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

  const toggleDay = (dayKey, enabled) => {
    setSettings((prev) => ({
      ...prev,
      days: {
        ...prev.days,
        [dayKey]: {
          ...prev.days[dayKey],
          enabled,
        },
      },
    }));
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
    Alert.alert("Kaydedildi", result.localOnly ? "Ayarlar bu cihazda kaydedildi." : "Çalışma günlerin güncellendi.");
  };

  if (!settings) {
    return <SettingsPage title="Çalışma Günlerim" />;
  }

  return (
    <SettingsPage title="Çalışma Günlerim">
      <SectionCard style={styles.hero}>
        <Text style={sharedStyles.title}>Haftalık çalışma düzeni</Text>
        <Text style={sharedStyles.sub}>
          Varsayılan olarak Pazartesi - Cuma açık, Cumartesi ve Pazar kapalı gelir. Kapalı günlerde randevu alınamaz.
        </Text>
      </SectionCard>

      <SectionCard style={styles.listCard}>
        {WEEK_DAYS.map((day, index) => {
          const active = Boolean(settings.days?.[day.key]?.enabled);
          return (
            <View key={day.key}>
              <View style={styles.row}>
                <View>
                  <Text style={styles.dayLabel}>{day.label}</Text>
                  <Text style={styles.daySub}>{active ? "Çalışıyor" : "Çalışmıyor"}</Text>
                </View>
                <Switch
                  value={active}
                  onValueChange={(value) => toggleDay(day.key, value)}
                  trackColor={{ false: "#E2E8F0", true: `${PRIMARY}66` }}
                  thumbColor={active ? PRIMARY : "#FFFFFF"}
                />
              </View>
              {index < WEEK_DAYS.length - 1 ? <View style={styles.divider} /> : null}
            </View>
          );
        })}
      </SectionCard>

      <TouchableOpacity style={[sharedStyles.button, saving && styles.disabledBtn]} disabled={saving} onPress={save}>
        <Text style={sharedStyles.buttonText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
      </TouchableOpacity>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8, marginBottom: 16 },
  listCard: { paddingVertical: 4, marginBottom: 16 },
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  dayLabel: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  daySub: { marginTop: 4, fontSize: 12, color: "#64748B", fontWeight: "600" },
  divider: { height: 1, backgroundColor: "#EEF2F7" },
  disabledBtn: { opacity: 0.7 },
});
