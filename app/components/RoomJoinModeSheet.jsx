import { Ionicons } from "@expo/vector-icons";
import { Image, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";

const SHADOW_GHOST_ICON = require("../../assets/images/icon-profile.png");

export default function RoomJoinModeSheet({ visible, submitting, error, onClose, onSelect }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.joinModeOverlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Katılım seçeneklerini kapat"
          disabled={submitting}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View style={styles.joinModeCard} accessibilityViewIsModal>
          <View style={styles.joinModeIconWrap}>
            <Image source={SHADOW_GHOST_ICON} style={styles.joinModeIcon} resizeMode="contain" />
          </View>
          <Text style={styles.joinModeTitle}>Odaya nasıl katılmak istersin?</Text>
          <Text style={styles.joinModeText}>
            Aboneliğin sayesinde bu odaya rumuzlu (anonim) olarak da katılabilirsin.
          </Text>

          <View style={styles.joinModeOptions}>
            <TouchableOpacity
              style={styles.joinModeOption}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel="Rumuz ile katıl"
              disabled={submitting}
              onPress={() => onSelect(true)}
            >
              <View style={styles.joinModeOptionIcon}>
                <Ionicons name="eye-off-outline" size={18} color="#6B7280" />
              </View>
              <View style={styles.joinModeOptionBody}>
                <Text style={styles.joinModeOptionTitle}>Rumuz ile katıl</Text>
                <Text style={styles.joinModeOptionSub}>
                  İsmin “Rumuz” görünür, fotoğrafın gizlenir
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.joinModeOption, styles.joinModeOptionPrimary]}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel="Kendi ismimle katıl"
              disabled={submitting}
              onPress={() => onSelect(false)}
            >
              <View style={[styles.joinModeOptionIcon, styles.joinModeOptionIconPrimary]}>
                <Ionicons name="person-outline" size={18} color="#B75B4F" />
              </View>
              <View style={styles.joinModeOptionBody}>
                <Text style={[styles.joinModeOptionTitle, styles.joinModeOptionTitlePrimary]}>
                  Kendi ismimle katıl
                </Text>
                <Text style={styles.joinModeOptionSub}>
                  Diğer katılımcılar seni tanır
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#B75B4F" />
            </TouchableOpacity>
          </View>

          {submitting ? (
            <Text accessibilityLiveRegion="polite" style={styles.joinModeStatus}>Katılım isteği gönderiliyor…</Text>
          ) : error ? (
            <Text accessibilityRole="alert" style={[styles.joinModeStatus, styles.joinModeError]}>{error}</Text>
          ) : null}

          <View style={styles.joinModeNote}>
            <Ionicons name="heart-outline" size={15} color="#B75B4F" />
            <Text style={styles.joinModeNoteText}>
              Kendine güven. Hazır hissettiğinde maskeni indirip kendin olmaya
              başlamanı öneririz — gerçek bağ orada kuruluyor.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  joinModeOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
  },
  joinModeCard: {
    width: "100%",
    maxWidth: 560,
    backgroundColor: "#fff",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    maxHeight: "88%",
  },
  joinModeIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0F1B3D",
    marginBottom: 12,
  },
  joinModeIcon: {
    width: 30,
    height: 30,
  },
  joinModeTitle: {
    color: "#111827",
    textAlign: "center",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  joinModeText: {
    color: "#6B7280",
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
  },
  joinModeOptions: {
    gap: 10,
    marginTop: 18,
  },
  joinModeOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E9EBEF",
    backgroundColor: "#F8F9FB",
  },
  joinModeOptionPrimary: {
    borderColor: "#E7C4BC",
    backgroundColor: "#FCF3F1",
  },
  joinModeOptionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EDEFF3",
  },
  joinModeOptionIconPrimary: {
    backgroundColor: "#F3DED9",
  },
  joinModeOptionBody: {
    flex: 1,
  },
  joinModeOptionTitle: {
    color: "#1F2430",
    fontSize: 14.5,
    fontWeight: "800",
  },
  joinModeOptionTitlePrimary: {
    color: "#7A3B33",
  },
  joinModeOptionSub: {
    color: "#8B94A6",
    fontSize: 12,
    marginTop: 2,
  },
  joinModeStatus: { marginTop: 12, fontSize: 13, lineHeight: 18, textAlign: "center", color: "#64584F" },
  joinModeError: { color: "#A12E25" },
  joinModeNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 13,
    borderRadius: 14,
    backgroundColor: "#FBF1EE",
  },
  joinModeNoteText: {
    flex: 1,
    flexShrink: 1,
    color: "#8A5B52",
    fontSize: 12.5,
    lineHeight: 18,
  },
});
