import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { COLORS } from "../src/theme/colors";

export default function TeamMemberCard({ member }) {
  const { fontScale } = useWindowDimensions();
  const [failedPhoto, setFailedPhoto] = useState(null);
  const hasPhoto = Boolean(member.photo && failedPhoto !== member.photo);
  return (
    <View style={[styles.card, fontScale > 1.4 && styles.stacked]}>
      <View style={styles.portrait}>
        {hasPhoto ? (
          <Image source={{ uri: member.photo }} style={styles.photo} resizeMode="cover" accessibilityLabel={`${member.name} fotoğrafı`} onError={() => setFailedPhoto(member.photo)} />
        ) : (
          <View style={styles.placeholder} accessible accessibilityLabel={`${member.name}: fotoğraf eklenmemiş`}>
            <Ionicons name={member.id === "jungle-software" ? "code-slash-outline" : "person-outline"} size={26} color="#B49B89" />
          </View>
        )}
      </View>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.name}>{member.name}</Text>
        <View style={styles.roleRow}><View style={styles.roleMark} /><Text style={styles.role}>{member.role}</Text></View>
        <Text style={styles.description}>{member.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "flex-start", gap: 14, padding: 14, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: "#E8DED5", backgroundColor: "#FFFEFC" },
  stacked: { flexDirection: "column" },
  portrait: { width: 72, height: 88, borderRadius: 12, overflow: "hidden", flexShrink: 0, backgroundColor: "#F4EEE7" },
  photo: { width: "100%", height: "100%" },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, alignSelf: "stretch" },
  name: { fontSize: 15, lineHeight: 22, fontWeight: "600", color: COLORS.text, letterSpacing: -0.2 },
  roleRow: { flexDirection: "row", alignItems: "flex-start", gap: 5, marginTop: 5 },
  roleMark: { width: 3, height: 3, borderRadius: 2, backgroundColor: COLORS.primary, marginTop: 7, flexShrink: 0 },
  role: { flex: 1, fontSize: 11, lineHeight: 17, fontWeight: "500", color: COLORS.primary },
  description: { fontSize: 12, lineHeight: 19, color: "#938074", marginTop: 7 },
});
