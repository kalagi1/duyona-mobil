import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const PRIMARY = "#A34A38";

export default function ProfileActionMenu({
  visible,
  onClose,
  onBlock,
  onReport,
  blockLabel = "Engelle",
}) {
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const closeAll = () => {
    setReportOpen(false);
    setReason("");
    setSubmitting(false);
    setBlocking(false);
    onClose?.();
  };

  const handleReport = async () => {
    const trimmed = reason.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    const ok = await onReport?.(trimmed);
    setSubmitting(false);
    if (ok !== false) {
      closeAll();
    }
  };

  const handleBlock = async () => {
    if (blocking) return;
    setBlocking(true);
    const ok = await onBlock?.();
    setBlocking(false);
    if (ok !== false) {
      closeAll();
    }
  };

  return (
    <>
      <Modal transparent visible={visible && !reportOpen} animationType="fade" onRequestClose={closeAll}>
        <TouchableOpacity activeOpacity={1} style={styles.overlay} onPress={closeAll}>
          <TouchableOpacity activeOpacity={1} style={styles.popover} onPress={() => {}}>
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                onClose?.();
                setReportOpen(true);
              }}
            >
              <Ionicons name="flag-outline" size={18} color="#1F2937" />
              <Text style={styles.menuText}>Şikayet Et</Text>
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.menuRow} onPress={handleBlock} disabled={blocking}>
              {blocking ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <Ionicons name="ban-outline" size={18} color="#DC2626" />
              )}
              <Text style={styles.menuTextDanger}>{blockLabel}</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal transparent visible={reportOpen} animationType="fade" onRequestClose={closeAll}>
        <View style={styles.reportOverlay}>
          <TouchableOpacity style={styles.reportBackdrop} activeOpacity={1} onPress={closeAll} />
          <View style={styles.reportCard}>
            <Text style={styles.reportTitle}>Kullanıcıyı Şikayet Et</Text>
            <Text style={styles.reportText}>
              Şikayet nedenini yaz. Bu bildirim yönetim tarafına kaydedilecek.
            </Text>
            <TextInput
              value={reason}
              onChangeText={setReason}
              placeholder="Şikayet nedenini yaz..."
              placeholderTextColor="#94A3B8"
              multiline
              style={styles.reportInput}
              textAlignVertical="top"
              autoFocus
            />
            <View style={styles.reportActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={closeAll}>
                <Text style={styles.cancelText}>Vazgeç</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, !reason.trim() && styles.submitBtnDisabled]}
                onPress={handleReport}
                disabled={!reason.trim() || submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.submitText}>Gönder</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.08)",
  },
  popover: {
    position: "absolute",
    top: 94,
    right: 18,
    width: 184,
    backgroundColor: "#fff",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#0F172A",
    shadowOpacity: 0.14,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
    overflow: "hidden",
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  menuText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1F2937",
  },
  menuTextDanger: {
    fontSize: 14,
    fontWeight: "700",
    color: "#DC2626",
  },
  reportOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    backgroundColor: "rgba(15,23,42,0.35)",
  },
  reportBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  reportCard: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 20,
  },
  reportTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },
  reportText: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 20,
    color: "#64748B",
  },
  reportInput: {
    minHeight: 118,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginTop: 16,
    color: "#0F172A",
    fontSize: 14,
    backgroundColor: "#fff",
  },
  reportActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  cancelText: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 14,
  },
  submitBtn: {
    flex: 1,
    height: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
  },
  submitBtnDisabled: {
    opacity: 0.5,
  },
  submitText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 14,
  },
});
