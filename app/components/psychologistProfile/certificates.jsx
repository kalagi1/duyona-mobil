import { StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const certificates = [
  "Klinisyen Psikoloji Diploması",
  "Bilişsel Davranışçı Terapi Sertifikası",
  "Grup Terapisi Sertifikası",
];

export default function CertificatesCard() {
  return (
    <>
      <Text style={styles.title}>Sertifikalar</Text>

      {certificates.map((item, index) => (
        <View key={index}>
          <View style={styles.row}>
            <View style={styles.iconWrapper}>
              <Ionicons name="ribbon-outline" size={22} color="#2E7D32" />
            </View>
            <Text style={styles.text}>{item}</Text>
          </View>

          {index !== certificates.length - 1 && (
            <View style={styles.divider} />
          )}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
  },
  iconWrapper: {
    width: 36,
    alignItems: "center",
  },
  text: {
    fontSize: 16,
    color: "#0F172A",
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginLeft: 36,
  },
});