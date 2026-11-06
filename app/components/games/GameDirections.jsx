import { MaterialIcons } from "@expo/vector-icons";
import { StyleSheet, TouchableOpacity, View } from "react-native";
const DIRECTIONS = [["left", "Sol", "arrow-back"], ["up", "Yukarı", "arrow-upward"], ["down", "Aşağı", "arrow-downward"], ["right", "Sağ", "arrow-forward"]];
export default function GameDirections({ onDirection, disabled = false }) {
  return <View style={styles.row}>{DIRECTIONS.map(([direction, label, icon]) => <TouchableOpacity key={direction} accessibilityRole="button" accessibilityLabel={`${label} hareket et`} disabled={disabled} accessibilityState={{ disabled }} onPress={() => onDirection(direction)} style={[styles.button, disabled && styles.disabled]}><MaterialIcons name={icon} size={24} color="#A34A38" /></TouchableOpacity>)}</View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", gap: 8, paddingVertical: 4 },
  button: { width: 52, height: 52, borderRadius: 16, borderWidth: 1, borderColor: "#EFD8CF", backgroundColor: "#F7E7E0", alignItems: "center", justifyContent: "center" },
  disabled: { opacity: 0.4 },
});
