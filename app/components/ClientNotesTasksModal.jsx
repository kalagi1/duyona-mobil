import AppHeader from "./AppHeader";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";

const PRIMARY = "#A34A38";

export default function ClientNotesTasksModal({ visible, onClose, client }) {
  if (!client) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <AppHeader title={client.name || "Danışan"} showBack onBackPress={onClose} />

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => {
              onClose();
              router.push({ pathname: "/profile/client-notes", params: { id: String(client.id) } });
            }}
          >
            <Text style={styles.primaryButtonText}>Notlar</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => {
              onClose();
              router.push({ pathname: "/profile/client-tasks", params: { id: String(client.id) } });
            }}
          >
            <Text style={styles.primaryButtonText}>Ödevler</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  card: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
    maxHeight: "85%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#3a1f1a",
  },
  primaryButton: {
    marginTop: 12,
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "700",
  },
});
