import { formContainerStyle } from "../src/theme/formInput";
import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Alert } from "../src/lib/feedback/store";
import { SettingsPage, SectionCard, sharedStyles } from "./_settingsShared";
import { useProfileQuery } from "../src/hooks/useAppQueries";
import { queryClient } from "../src/lib/queryClient";
import apiClient from "../src/lib/apiClient";
import { queryKeys } from "../src/services/queryOptions";

const normalizeIban = (value = "") =>
  String(value)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim()
    .slice(0, 34);

export default function EarningsScreen() {
  const { data: profile } = useProfileQuery();
  const [iban, setIban] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setIban(normalizeIban(profile?.iban || ""));
  }, [profile?.iban]);

  const saveIban = async () => {
    const cleanedIban = String(iban || "").replace(/\s+/g, "");

    if (!cleanedIban) {
      Alert.alert("Eksik Bilgi", "Lütfen IBAN bilgisini gir.");
      return;
    }

    if (cleanedIban.length < 24) {
      Alert.alert("Geçersiz IBAN", "IBAN bilgisini eksiksiz gir.");
      return;
    }

    if (saving) return;
    setSaving(true);

    try {
      const { data } = await apiClient.post("/profile", { iban: cleanedIban });
      queryClient.setQueryData(queryKeys.profile(), data || { ...(profile || {}), iban: cleanedIban });
      await queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
      Alert.alert("Kaydedildi", "IBAN bilgisi güncellendi.");
    } catch (error) {
      Alert.alert("Hata", error?.response?.data?.message || "IBAN bilgisi kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsPage title="Ödemeler ve Kazançlar">
      <SectionCard style={styles.hero}>
        <Text style={sharedStyles.title}>IBAN bilgini ekle</Text>
        <Text style={sharedStyles.sub}>
          Psikolog ödemeleri için kullanacağın IBAN bilgisini buradan kaydedebilirsin.
        </Text>
      </SectionCard>

      <SectionCard style={styles.formCard}>
        <Text style={sharedStyles.label}>IBAN</Text>
        <View style={formContainerStyle(styles.inputWrap)}>
          <TextInput
            value={iban}
            onChangeText={(value) => setIban(normalizeIban(value))}
            placeholder="TR00 0000 0000 0000 0000 0000 00"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            autoCorrect={false}
            keyboardType="default"
            style={styles.input}
          />
        </View>
        <Text style={styles.note}>
          Boşluklar otomatik düzenlenir. Kayıt sırasında yalnızca harf ve rakamlar gönderilir.
        </Text>
      </SectionCard>

      <TouchableOpacity style={[sharedStyles.button, saving && styles.disabledBtn]} disabled={saving} onPress={saveIban}>
        <Text style={sharedStyles.buttonText}>{saving ? "Kaydediliyor..." : "Kaydet"}</Text>
      </TouchableOpacity>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 8, marginBottom: 16 },
  formCard: { gap: 14, marginBottom: 16 },
  inputWrap: {
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    paddingVertical: 14,
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
  },
  disabledBtn: { opacity: 0.7 },
});
