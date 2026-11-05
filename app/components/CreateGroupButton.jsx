import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity } from "react-native";

export default function CreateGroupButton({ onPress } = {}) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress || (() => router.push("/messages/create-group"))} style={styles.button}>
    <MaterialIcons name="group-add" size={23} color="#A34A38" />
    <Text style={styles.label}>Grup oluştur</Text>
  </TouchableOpacity>;
}
const styles = StyleSheet.create({
  button: { marginHorizontal: 16, marginTop: 10, marginBottom: 8, paddingHorizontal: 16, paddingVertical: 13, borderRadius: 16, backgroundColor: "#F8EDE8", borderColor: "#F8EDE8", borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  label: { fontSize: 14, fontWeight: "700", color: "#A34A38" },
});
