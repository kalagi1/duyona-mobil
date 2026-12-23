import { Ionicons } from "@expo/vector-icons";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { AccessibilityInfo, AppState, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { feedback } from "../src/lib/feedback/store";
import { useModalGate } from "../src/lib/modalGate";

function FeedbackContent({ item, inline }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(() => Keyboard.metrics?.()?.height || 0);
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled().then(value => { if (mounted) setScreenReader(value); });
    const listener = AccessibilityInfo.addEventListener("screenReaderChanged", setScreenReader);
    return () => { mounted = false; listener.remove(); };
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", event => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardHeight(0));
    if (item.kind === "sheet") Keyboard.dismiss();
    AccessibilityInfo.announceForAccessibility([item.title, item.message].filter(Boolean).join(". "));
    return () => { show.remove(); hide.remove(); };
  }, [item.id, item.kind, item.title, item.message]);
  useEffect(() => {
    if (item.kind !== "toast" || screenReader) return;
    let timeout;
    const arm = () => {
      clearTimeout(timeout);
      if (AppState.currentState === "active") timeout = setTimeout(() => feedback.dismiss(item.id), Math.min(8000, Math.max(3500, String(item.message || item.title).length * 45)));
    };
    arm();
    const listener = AppState.addEventListener("change", arm);
    return () => { clearTimeout(timeout); listener.remove(); };
  }, [item.id, item.kind, item.message, item.title, screenReader]);

  const title = String(item.title || "");
  const generic = /^(tamam|başarılı|bilgi|uyarı|hata)$/i.test(title);
  const text = [!generic || !item.message ? title : "", item.message].filter(Boolean).join("\n");
  const failure = /hata|başarısız|tamamlanamadı|silinemedi|kaydedilemedi|yüklenemedi/i.test(`${title} ${item.message}`);
  const success = !failure && /silindi|kaydedildi|gönderildi|başarılı|tamamlandı|kaldırıldı|gizlendi|arşive alındı/i.test(`${title} ${item.message}`);
  if (item.kind === "toast") return (
    <View pointerEvents="box-none" style={[styles.toastPosition, { bottom: keyboardHeight ? keyboardHeight + 12 : Math.max(insets.bottom, 12) + (inline ? 12 : 78) }]}>
      <View style={styles.toast} accessibilityLiveRegion="polite">
        <Ionicons name={failure ? "alert-circle-outline" : success ? "checkmark-circle-outline" : "information-circle-outline"} size={20} color={failure ? "#F7B5AA" : "#FFFFFF"} />
        <Text style={styles.toastText}>{text}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Bildirimi kapat" hitSlop={8} style={styles.close} onPress={() => feedback.dismiss(item.id)}>
          <Ionicons name="close" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable accessibilityLabel="Uyarıyı kapat" accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={() => feedback.dismiss(item.id)} />
      <View style={[styles.sheet, { maxHeight: height - insets.top - 24, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.handle} />
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {!!title && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
          {!!item.message && <Text style={styles.message}>{item.message}</Text>}
          <View style={styles.actions}>
            {[...item.buttons.filter(b => b.style !== "cancel"), ...item.buttons.filter(b => b.style === "cancel")].map((button, index) => {
              const cancel = button.style === "cancel";
              const destructive = button.style === "destructive";
              const menu = item.buttons.length > 2 && !cancel;
              const icon = destructive ? "trash-outline" : /fotoğraf çek|kamera/i.test(button.text) ? "camera-outline" : /galeri|kütüphane|fotoğraf/i.test(button.text) ? "images-outline" : /görüntüle|göster/i.test(button.text) ? "eye-outline" : /ekle|yeni/i.test(button.text) ? "add-outline" : "chevron-forward";
              return <Pressable key={index} accessibilityRole="button" onPress={() => feedback.finish(item.id, button)}
                style={({ pressed }) => [styles.action, cancel ? styles.cancel : destructive ? styles.destructive : styles.primary, menu && styles.menuAction, pressed && styles.pressed]}>
                {menu ? <Ionicons name={icon} size={20} color={destructive ? "#B44335" : "#68707C"} /> : null}
                <Text style={[styles.actionText, cancel && styles.cancelText, menu && styles.menuText, destructive && styles.destructiveText]}>{button.text}</Text>
              </Pressable>;
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

export default function FeedbackHost({ hostId = undefined, depth = 0 }) {
  const generatedId = useId();
  const id = hostId || generatedId;
  const { current, host } = useSyncExternalStore(feedback.subscribe, feedback.getSnapshot, feedback.getSnapshot);
  useEffect(() => feedback.registerHost(id, depth), [id, depth]);
  const item = host === id ? current : null;
  const rootSheet = depth === 0 && item?.kind === "sheet";
  const rootSheetShown = useModalGate(rootSheet);
  if (rootSheet) return (
    <Modal visible={rootSheetShown} transparent animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={() => feedback.handleBack(id)}>
      <FeedbackContent key={item.id} item={item} inline />
    </Modal>
  );
  return item ? <FeedbackContent key={item.id} item={item} inline={depth > 0} /> : null;
}

const styles = StyleSheet.create({
  toastPosition: { position: "absolute", left: 16, right: 16, zIndex: 10000, elevation: 10000, alignItems: "center" },
  toast: { width: "100%", maxWidth: 480, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#27252A", borderRadius: 16, paddingLeft: 14, paddingRight: 8, paddingVertical: 10, shadowColor: "#000000", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  toastText: { flex: 1, color: "#FFFFFF", fontSize: 13, lineHeight: 19, fontWeight: "500" },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 10001, elevation: 10001, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.28)" },
  sheet: { alignSelf: "center", width: "100%", maxWidth: 560, backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 },
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 20 },
  content: { paddingHorizontal: 20 },
  title: { color: "#1F232B", fontSize: 18, lineHeight: 25, fontWeight: "600", marginBottom: 8 },
  message: { color: "#68707C", fontSize: 14, lineHeight: 21 },
  actions: { gap: 8, marginTop: 22 },
  action: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: "#A34A38" },
  cancel: { backgroundColor: "#F4F4F5" },
  destructive: { backgroundColor: "#FFF1EE" },
  menuAction: { flexDirection: "row", justifyContent: "flex-start", gap: 12, backgroundColor: "#F7F7F8" },
  menuText: { color: "#1F232B", textAlign: "left", flex: 1 },
  actionText: { fontSize: 14, fontWeight: "600", color: "#FFFFFF", textAlign: "center" },
  cancelText: { color: "#68707C" },
  destructiveText: { color: "#B44335" },
  pressed: { opacity: 0.65 },
});
