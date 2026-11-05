import { MaterialIcons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";


export default function CertificateWarningModal({ visible, onClose }) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <View accessible={false} style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: "#DADDE3", marginBottom: 16 }} />

          {/* ICON */}
          <View style={styles.iconWrapper}>
            <MaterialIcons name="warning-amber" size={24} color="#A34A38" />
          </View>

          <Text style={styles.title}>Uyarı</Text>

          <Text style={styles.message}>
            Sertifikalarınız ve eğitim durumunuz güncellenmediği için randevu
            alamazsınız.
          </Text>

          <TouchableOpacity style={styles.button} onPress={onClose}>
            <Text style={styles.buttonText}>Tamam</Text>
          </TouchableOpacity>

        </View>
      </View>
    </Modal>
  );
}


const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.28)",
    justifyContent: "flex-end",
    alignItems: "stretch",

    padding: 0, paddingHorizontal: 0, paddingBottom: 0,
  },
  modal: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 0,
    padding: 20,
    alignItems: "center",
    elevation: 0,

    maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36, marginBottom: 0, shadowOpacity: 0,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
    color: "#111",
  },
  message: {
    fontSize: 15,
    textAlign: "center",
    color: "#444",
    marginBottom: 20,
    lineHeight: 22,
  },
  button: {
    backgroundColor: "#A34A38",
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 10,
  },
  buttonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
});
