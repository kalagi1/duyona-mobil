import { useEffect, useState } from "react";
import { Platform, StyleSheet, Switch, Text, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { PRIMARY, SectionCard } from "../profile/_settingsShared";
import { getAndroidAdConsent, setAndroidAdConsent } from "../src/lib/adTracking";
import apiClient from "../src/lib/apiClient";
import { Alert } from "../src/lib/feedback/store";
import { SETTINGS } from "../src/theme/settings";

function ConsentRow({ icon, title, text, value, disabled, onChange }) {
  return (
    <SectionCard style={styles.card}>
      <View style={styles.row}>
        <View style={SETTINGS.icon}>
          <MaterialIcons name={icon} size={20} color={PRIMARY} />
        </View>
        <View style={styles.info}>
          <Text style={SETTINGS.label}>{title}</Text>
          <Text style={styles.text}>{text}</Text>
        </View>
        <Switch
          accessibilityLabel={title}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ false: "#E2E8F0", true: PRIMARY }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#E2E8F0"
        />
      </View>
    </SectionCard>
  );
}

// Gizlilik Tercihleri: verilen acik rizalar buradan geri alinir.
export default function ConsentSettings() {
  const [mood, setMood] = useState(null);
  const [ads, setAds] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    apiClient.get("/health-consent").then(({ data }) => alive && setMood(data)).catch(() => {});
    if (Platform.OS === "android") getAndroidAdConsent().then((value) => alive && setAds(value));
    return () => { alive = false; };
  }, []);

  const saveMood = async (granted) => {
    setBusy(true);
    try {
      const { data } = await apiClient.post("/health-consent", { granted });
      setMood(data);
    } catch {
      Alert.alert("Hata", "Tercihin kaydedilemedi. Lütfen tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  const changeMood = (granted) => {
    if (!granted) {
      Alert.alert("Onayı geri çek", "Ruh hali kayıtların kalıcı olarak silinecek ve bu özellik kapanacak.", [
        { text: "Vazgeç", style: "cancel" },
        { text: "Geri çek ve sil", style: "destructive", onPress: () => saveMood(false) },
      ]);
      return;
    }
    Alert.alert(mood.title, mood.text, [
      { text: "Vazgeç", style: "cancel" },
      { text: "Onay veriyorum", onPress: () => saveMood(true) },
    ]);
  };

  const changeAds = async (granted) => {
    try {
      await setAndroidAdConsent(granted);
      setAds(granted);
    } catch {
      Alert.alert("Hata", "Tercihin kaydedilemedi. Lütfen tekrar dene.");
    }
  };

  return (
    <>
      {mood ? (
        <ConsentRow
          icon="self-improvement"
          title="Ruh hali kayıtları"
          text="Ruh hali kayıtlarının saklanmasına verdiğin açık rıza. Kapatırsan kayıtların silinir."
          value={mood.granted === true}
          disabled={busy}
          onChange={changeMood}
        />
      ) : null}
      {ads !== null ? (
        <ConsentRow
          icon="insights"
          title="Reklam ölçümü"
          text="Açarsan uygulama açılışı, kayıt ve satın alma bilgisi reklam ölçümü için Meta ile paylaşılır."
          value={ads}
          onChange={changeAds}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  info: { flex: 1 },
  text: { ...SETTINGS.caption, marginTop: 3 },
});
