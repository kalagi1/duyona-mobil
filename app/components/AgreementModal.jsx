import { AppHeaderIconButton } from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Modal from "./AppModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const PRIMARY = "#A34A38";

export default function AgreementModal({
  visible,
  title,
  subtitle,
  content,
  accepted,
  onToggleAccepted,
  onClose,
  onConfirm,
  confirmLabel = "Onayla",
  checkboxLabel = "Sözleşmeyi okudum, anladım ve onaylıyorum.",
  loading = false,
  readOnly = false,
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Sözleşmeyi kapat" />
          <View style={[styles.sheet, { height: Math.min(height * 0.86, height - insets.top - 12), paddingBottom: Math.max(insets.bottom, 12) }]} accessibilityViewIsModal>
            <View style={styles.handleWrap}><View style={styles.handle} /></View>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} accessibilityRole="header">{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <AppHeaderIconButton icon="close" onPress={onClose} accessibilityLabel="Sözleşmeyi kapat" />
            </View>

            <ScrollView
              style={styles.contentWrap}
              contentContainerStyle={styles.contentInner}
              showsVerticalScrollIndicator={false}
            >
              {loading ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator color={PRIMARY} />
                  <Text style={styles.loadingText}>Sözleşme yükleniyor...</Text>
                </View>
              ) : (
                <Text style={styles.contentText}>{content || "Sözleşme metni bulunamadı."}</Text>
              )}
            </ScrollView>

            {!readOnly && <TouchableOpacity
              activeOpacity={0.9}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: Boolean(accepted), disabled: loading }}
              disabled={loading}
              style={styles.checkboxRow}
              onPress={onToggleAccepted}
            >
              <View style={[styles.checkbox, accepted && styles.checkboxActive]}>
                {accepted ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <Text style={styles.checkboxText}>{checkboxLabel}</Text>
            </TouchableOpacity>}

            <View style={styles.footer}>
              {!readOnly && <TouchableOpacity accessibilityRole="button" style={styles.secondaryBtn} onPress={onClose}>
                <Text style={styles.secondaryBtnText}>Vazgeç</Text>
              </TouchableOpacity>}
              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  (!readOnly && !accepted || loading) && styles.primaryBtnDisabled,
                ]}
                accessibilityRole="button"
                disabled={(!readOnly && !accepted) || loading}
                onPress={onConfirm}
              >
                <Text style={styles.primaryBtnText}>{confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    overflow: "hidden",
  },
  handleWrap: { alignItems: "center", paddingTop: 10, paddingBottom: 18 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: "#D0D5DD" },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#121826",
  },
  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: "#667085",
    lineHeight: 18,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  contentWrap: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    backgroundColor: "#FCFCFD",
    flex: 1,
    minHeight: 0,
  },
  contentInner: {
    padding: 16,
  },
  contentText: {
    fontSize: 13,
    lineHeight: 21,
    color: "#344054",
  },
  loadingState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: "#667085",
  },
  checkboxRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkboxActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  checkboxText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: "#344054",
    fontWeight: "600",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
    marginBottom: 0,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#475467",
  },
  primaryBtn: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
  },
  primaryBtnDisabled: {
    opacity: 0.55,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#fff",
    textAlign: "center",
  },
});
