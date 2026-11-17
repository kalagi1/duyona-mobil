import { formFieldStyle } from "./src/theme/formInput";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AppHeader from "./components/AppHeader";
import AppButton from "./components/AppButton";
import { submitContentReport } from "./src/services/contentReports";

const REASONS = ["Spam veya yanıltıcı içerik", "Taciz veya zorbalık", "Nefret söylemi", "Şiddet veya tehlikeli içerik", "Uygunsuz içerik", "Diğer"];
export default function ReportScreen() {
  const params = useLocalSearchParams();
  const [selected, setSelected] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const scrollRef = useRef(null);
  const descriptionRef = useRef(null);
  const valid = Boolean(params.id && ["post", "user", "comment", "room"].includes(params.type));
  const canSubmit = valid && selected && (selected !== "Diğer" || description.trim());
  const revealDescription = () => {
    const scroll = scrollRef.current;
    const input = descriptionRef.current;
    if (!scroll || !input?.isFocused()) return;

    // The scroll responder measures the field relative to the scroll content.
    scroll.getNativeScrollRef()?.measureInWindow((_x, top) => {
      if (descriptionRef.current === input && input.isFocused()) {
        scroll.scrollResponderScrollNativeHandleToKeyboard(input, Math.max(0, top) + 24, true);
      }
    });
  };
  const submit = async () => {
    if (!canSubmit || lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      await submitContentReport(params.type, String(params.id), [selected, description.trim()].filter(Boolean).join(": "), params);
      setSent(true);
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || "Bildirim gönderilemedi. Tekrar dene.");
    } finally { lock.current = false; setBusy(false); }
  };
  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={styles.screen}>
      <AppHeader title="Bildir" showBack onBackPress={() => router.back()} />
      <KeyboardAvoidingView style={styles.screen} enabled={Platform.OS === "android"} behavior="height">
        <ScrollView
          ref={scrollRef}
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          onKeyboardDidShow={revealDescription}
          contentContainerStyle={styles.content}
        >
          {sent ? <View style={styles.success}>
            <Ionicons name="checkmark-circle-outline" size={56} color="#A34A38" />
            <Text style={styles.title}>Bildirimin alındı</Text>
            <Text style={styles.subtitle}>İncelememiz için iletildi. Teşekkür ederiz.</Text>
            <AppButton title="Geri dön" onPress={() => router.back()} />
          </View> : <>
            <Text style={styles.title}>Neden bildiriyorsun?</Text>
            <Text style={styles.subtitle}>En uygun nedeni seç. Gerekirse aşağıya ayrıntı ekleyebilirsin.</Text>
            {REASONS.map(reason => <TouchableOpacity key={reason} disabled={busy} accessibilityRole="radio" accessibilityState={{ checked: selected === reason }} onPress={() => setSelected(reason)} style={styles.reason}>
              <Text style={styles.reasonText}>{reason}</Text>
              <Ionicons name={selected === reason ? "radio-button-on" : "radio-button-off"} size={22} color={selected === reason ? "#A34A38" : "#A0A6B0"} />
            </TouchableOpacity>)}
            <Text style={styles.label}>Açıklama {selected === "Diğer" ? "" : "(isteğe bağlı)"}</Text>
            <TextInput ref={descriptionRef} onFocus={revealDescription} value={description} onChangeText={setDescription} editable={!busy} multiline maxLength={1500} textAlignVertical="top" placeholder="Ne olduğunu kısaca anlat…" style={formFieldStyle(styles.input, true)} />
            {(!valid || error) && <Text accessibilityRole="alert" style={styles.error}>{error || "Bildirilecek içerik bulunamadı."}</Text>}
            <AppButton title="Bildirimi gönder" loading={busy} disabled={!canSubmit || busy} onPress={submit} />
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { padding: 20, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: "800", color: "#202531", marginBottom: 8 },
  subtitle: { fontSize: 14, lineHeight: 21, color: "#7A8190", marginBottom: 22 },
  reason: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 17, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E6E8ED" },
  reasonText: { fontSize: 14, color: "#343A46", flex: 1 },
  label: { fontSize: 13, fontWeight: "700", color: "#343A46", marginTop: 24, marginBottom: 10 },
  input: { minHeight: 120, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: "#E6E8ED", fontSize: 14, marginBottom: 20, color: "#202531" },
  error: { color: "#C0392B", marginBottom: 16 },
  success: { gap: 12, paddingTop: 60, alignItems: "center" },
});
