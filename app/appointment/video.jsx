import { router } from "expo-router";
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

const PRIMARY = "#A34A38";

export default function VideoCallScreen() {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Video Görüşme</Text>
        <Text style={styles.body}>
          Bu ekran şu anda aktif kullanılmıyor. Seans görüşmeleri randevu odası üzerinden devam ediyor.
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => router.replace("/appointment/list")}>
          <Text style={styles.buttonText}>Randevularıma Dön</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: "#64748B",
    textAlign: "center",
    marginBottom: 20,
  },
  button: {
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});
