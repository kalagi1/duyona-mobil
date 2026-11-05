import { Ionicons } from "@expo/vector-icons";
import { Image, StyleSheet, TouchableOpacity, View } from "react-native";
import Modal from "./AppModal";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

export default function ProfilePhotoViewer({ uri, onClose }) {
  return (
    <Modal visible={Boolean(uri)} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaProvider>
        <SafeAreaView style={styles.screen}>
          <View style={styles.header}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Fotoğrafı kapat" onPress={onClose} style={styles.close}>
              <Ionicons name="close" size={25} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          <View style={styles.stage}>
            {uri ? <Image source={{ uri }} style={styles.image} resizeMode="contain" accessibilityLabel="Profil görseli" /> : null}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#080A0E" },
  header: { height: 52, paddingHorizontal: 16, alignItems: "flex-end", justifyContent: "center" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  stage: { flex: 1 },
  image: { width: "100%", height: "100%" },
});
