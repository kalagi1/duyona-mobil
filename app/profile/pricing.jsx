import { formContainerStyle } from "../src/theme/formInput";
import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SettingsPage, SectionCard, PRIMARY, sharedStyles } from "./_settingsShared";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import { queryKeys } from "../src/services/queryOptions";
import {
  getPsychologistSettingsFromProfile,
  persistPsychologistSettings,
} from "../src/lib/psychologistAvailability";

export default function PricingScreen() {
  const { data: profile } = useProfileQuery();
  const [settings, setSettings] = useState(null);
  const [fee, setFee] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const next = await getPsychologistSettingsFromProfile(profile || {});
      if (!active) return;
      setSettings(next);
      setFee(String(Math.round(Number(next.appointmentFee || 0))));
    })();
    return () => {
      active = false;
    };
  }, [profile]);

  const save = async () => {
    const numericFee = Number(String(fee).replace(/[^\d]/g, ""));
    if (!Number.isFinite(numericFee) || numericFee <= 0) {
      Alert.alert("Geçersiz Ücret", "Lütfen geçerli bir seans ücreti gir.");
      return;
    }
    if (!settings || saving) return;
    setSaving(true);
    const result = await persistPsychologistSettings({
      profile,
      settings: {
        ...settings,
        appointmentFee: numericFee,
      },
    });
    queryClient.setQueryData(queryKeys.profile(), result.profile);
    if (!result.localOnly) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      await queryClient.invalidateQueries({ queryKey: ["psychologists"] });
    }
    setSaving(false);
    Alert.alert("Kaydedildi", result.localOnly ? "Ücret bu cihazda kaydedildi." : "Seans ücretin güncellendi.");
  };

  return (
    <SettingsPage title="Ücretlendirmem">
      <SectionCard style={styles.hero}>
        <Text style={sharedStyles.title}>Seans ücretini belirle</Text>
        <Text style={sharedStyles.sub}>
          Danışanların gördüğü randevu ücretini buradan güncelleyebilirsin.
        </Text>
      </SectionCard>

      <SectionCard style={styles.formCard}>
        <Text style={sharedStyles.label}>45 dakikalık seans ücreti</Text>
        <View style={formContainerStyle(styles.inputWrap)}>
          <Text style={styles.currency}>₺</Text>
          <TextInput
            value={fee}
            onChangeText={(value) => setFee(String(value || "").replace(/[^\d]/g, ""))}
            keyboardType="number-pad"
            placeholder="850"
            placeholderTextColor="#94A3B8"
            style={styles.input}
          />
        </View>
        <View style={styles.noteBox}>
          <Text style={styles.noteTitle}>Dipnot</Text>
          <Text style={styles.noteText}>Seans ücretlendirmesi 45 dakika üzerinden yapılmalıdır.</Text>
        </View>
      </SectionCard>

      <TouchableOpacity style={[sharedStyles.button, saving && styles.disabledBtn]} disabled={saving} onPress={save}>
        <Text style={sharedStyles.buttonText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
      </TouchableOpacity>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8, marginBottom: 16 },
  formCard: { gap: 14, marginBottom: 16 },
  inputWrap: {
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  currency: { fontSize: 18, fontWeight: "800", color: PRIMARY, marginRight: 10 },
  input: { flex: 1, fontSize: 16, fontWeight: "700", color: "#0F172A" },
  noteBox: {
    borderRadius: 16,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
    padding: 14,
  },
  noteTitle: { fontSize: 12, fontWeight: "800", color: "#9A3412", marginBottom: 6 },
  noteText: { fontSize: 13, lineHeight: 20, color: "#9A3412" },
  disabledBtn: { opacity: 0.7 },
});
