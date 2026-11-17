import MenuBottomSheet from "./MenuBottomSheet";
import { openReportPage } from "../src/lib/reportNavigation";
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import ProfileStoryControls from "../../modules/stories/navigation/ProfileStoryControls";
import Modal from "./AppModal";

const PRIMARY = "#A34A38";

export default function ProfileActionMenu({
  visible,
  onClose,
  onBlock,
  reportUserId,
  storyUserId,
  blockLabel = "Engelle",
}) {

  const [blocking, setBlocking] = useState(false);

  const closeAll = () => {

    setBlocking(false);
    onClose?.();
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
      <MenuBottomSheet visible={visible} onClose={closeAll} title="Profil Seçenekleri" showCancel>
            {visible && storyUserId ? (
              <ProfileStoryControls
                key={storyUserId}
                userId={storyUserId}
                renderTrigger={({ busy, onPress }) => (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel="Hikâye ayarları"
                    accessibilityState={{ busy, disabled: busy }} style={styles.menuRow} disabled={busy} onPress={onPress}>
                    <Ionicons name="options-outline" size={18} color="#1F2937" />
                    <Text style={styles.menuText}>{busy ? "Yükleniyor…" : "Hikâye ayarları"}</Text>
                  </TouchableOpacity>
                )}
              />
            ) : null}
            <TouchableOpacity
              style={styles.menuRow}
              onPress={() => {
                onClose?.();
                openReportPage("user", reportUserId);
              }}
            >
              <Ionicons name="flag-outline" size={18} color="#1F2937" />
              <Text style={styles.menuText}>Bildir</Text>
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
          </MenuBottomSheet>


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
  menuRow: { minHeight: 48, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#F0F1F4" },
  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
  },
  menuText: { fontSize: 15, fontWeight: "600", color: "#111827" },
  menuTextDanger: {
    fontSize: 14,
    fontWeight: "700",
    color: "#DC2626",
  },
  reportOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 0,
    backgroundColor: "rgba(15,23,42,0.28)",

    padding: 0, paddingBottom: 0, alignItems: "stretch",
  },
  reportBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  reportCard: {
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 20,

    width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0, elevation: 0,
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
