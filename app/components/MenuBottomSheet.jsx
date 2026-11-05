import { useEffect, useId, useMemo } from "react";
import { useSheetOverlayHost } from "./SheetOverlayHost";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Modal from "./AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function MenuBottomSheet({ visible, onClose, title, children, showCancel = false, inline = false, surfaceStyle, titleStyle, handleStyle }) {
  const insets = useSafeAreaInsets();
  const host = useSheetOverlayHost();
  const id = useId();
  const content = useMemo(() => (
      <View style={[styles.overlay, (inline || host) && styles.inlineOverlay]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Menüyü kapat" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, surfaceStyle, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={[styles.handle, handleStyle]} />
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false}>
            {title ? <Text style={[styles.title, titleStyle]}>{title}</Text> : null}
            {children}
            {showCancel && <Pressable onPress={onClose} style={styles.cancel}><Text style={styles.cancelText}>Vazgeç</Text></Pressable>}
          </ScrollView>
        </View>
      </View>
  ), [inline, host, onClose, insets.bottom, title, children, showCancel, surfaceStyle, titleStyle, handleStyle]);
  useEffect(() => {
    if (!host || inline || !visible) return;
    host.put(id, content, onClose);
    return () => host.remove(id);
  }, [host, id, inline, visible, content, onClose]);
  if (inline) return visible ? content : null;
  if (host) return null;
  return <Modal transparent visible={Boolean(visible)} animationType="slide" onRequestClose={onClose}>{content}</Modal>;
}
const styles = StyleSheet.create({
  inlineOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, elevation: 100 },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,0.28)" },
  sheet: { width: "100%", maxHeight: "85%", maxWidth: 560, alignSelf: "center", backgroundColor: "#FFFFFF", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 18, paddingTop: 10, overflow: "hidden" },
  handle: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 },
  title: { fontSize: 18, fontWeight: "600", color: "#111827", marginBottom: 10 },
  cancel: { minHeight: 48, justifyContent: "center", marginTop: 6 },
  cancelText: { fontSize: 15, fontWeight: "700", color: "#6B7280" },
});
