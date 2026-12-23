import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import apiClient from "../src/lib/apiClient";
import { Alert } from "../src/lib/feedback/store";
import { SETTINGS } from "../src/theme/settings";
import AppButton from "./AppButton";

// Ruh hali kayitlari saglik verisi sayilabilir; acik riza olmadan ekran acilmaz.
export default function HealthConsentGate({ consent, onChange, onRetry }) {
  const [busy, setBusy] = useState(false);

  const save = async (granted) => {
    setBusy(true);
    try {
      const { data } = await apiClient.post("/health-consent", { granted });
      if (data?.granted !== granted) throw new Error("Tercih doğrulanamadı.");
      if (granted) onChange(data);
      else router.back();
    } catch {
      Alert.alert("Hata", "Tercihin kaydedilemedi. İnternetini kontrol edip tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  const refuse = () =>
    Alert.alert("Kayıtlarını sil", "Daha önce girdiğin ruh hali kayıtları varsa kalıcı olarak silinir.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Sil", style: "destructive", onPress: () => save(false) },
    ]);

  if (!consent) {
    return (
      <View style={styles.content}>
        <Text style={styles.text}>Ruh hali sayfası şu an açılamadı.</Text>
        <AppButton title="Tekrar dene" fullWidth onPress={onRetry} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>{consent.title}</Text>
      <Text style={styles.text}>{consent.text}</Text>
      <AppButton title="Onay veriyorum" fullWidth loading={busy} onPress={() => save(true)} />
      <AppButton title="Şimdi değil" variant="secondary" fullWidth disabled={busy} onPress={() => router.back()} />
      <Text style={styles.link} accessibilityRole="button" onPress={busy ? undefined : refuse}>
        Onay vermiyorum, eski kayıtlarımı sil
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14 },
  title: SETTINGS.heading,
  text: SETTINGS.body,
  link: { ...SETTINGS.caption, textAlign: "center", paddingVertical: 12, textDecorationLine: "underline" },
});
