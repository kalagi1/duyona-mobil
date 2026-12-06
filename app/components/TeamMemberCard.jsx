import { StyleSheet, Text, View } from "react-native";
import { COLORS } from "../src/theme/colors";

// Ekip kartında fotoğraf alanı yok; yalnız ad, rol ve açıklama gösterilir.
export default function TeamMemberCard({ member }) {
  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.name}>{member.name}</Text>
        <View style={styles.roleRow}><View style={styles.roleMark} /><Text style={styles.role}>{member.role}</Text></View>
        <Text style={styles.description}>{member.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: "#E8DED5", backgroundColor: "#FFFEFC" },
  copy: { flex: 1, minWidth: 0, alignSelf: "stretch" },
  name: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: COLORS.text, letterSpacing: -0.2 },
  roleRow: { flexDirection: "row", alignItems: "flex-start", gap: 5, marginTop: 5 },
  roleMark: { width: 3, height: 3, borderRadius: 2, backgroundColor: COLORS.primary, marginTop: 7, flexShrink: 0 },
  role: { flex: 1, fontSize: 11, lineHeight: 17, fontWeight: "500", color: COLORS.primary },
  description: { fontSize: 12, lineHeight: 19, color: "#938074", marginTop: 7 },
});
