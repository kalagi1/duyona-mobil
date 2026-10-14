import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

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
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <SafeAreaView
          style={[styles.sheetWrap, { paddingBottom: Math.max(insets.bottom, 16) }]}
          edges={["bottom"]}
        >
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{title}</Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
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

            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.checkboxRow}
              onPress={onToggleAccepted}
            >
              <View style={[styles.checkbox, accepted && styles.checkboxActive]}>
                {accepted ? <Ionicons name="checkmark" size={16} color="#fff" /> : null}
              </View>
              <Text style={styles.checkboxText}>{checkboxLabel}</Text>
            </TouchableOpacity>

            <View style={styles.footer}>
              <TouchableOpacity style={styles.secondaryBtn} onPress={onClose}>
                <Text style={styles.secondaryBtnText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.primaryBtn,
                  (!accepted || loading) && styles.primaryBtnDisabled,
                ]}
                disabled={!accepted || loading}
                onPress={onConfirm}
              >
                <Text style={styles.primaryBtnText}>{confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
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
  sheetWrap: {
    paddingHorizontal: 12,
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingHorizontal: 18,
    paddingTop: 18,
    maxHeight: "86%",
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    color: "#172033",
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
    maxHeight: 360,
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
    marginBottom: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 50,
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
    height: 50,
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
