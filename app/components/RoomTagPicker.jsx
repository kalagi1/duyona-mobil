import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import TurkishUppercaseText from "./TurkishUppercaseText";
import { ROOM_TAG_GROUPS, toggleRoomTag } from "../src/lib/roomTagSelection";

export default function RoomTagPicker({ selection, onChange }) {
  return (
    <>
      <Text style={styles.hint}>Her gruptan istediğin kadar etiket seçebilirsin.</Text>
      {ROOM_TAG_GROUPS.map((group) => {
        const chosen = selection[group.key] || [];
        return (
          <View key={group.key} style={styles.group}>
            {/* Seçili etiket sağda, görünmeyen kısımda kalabilir; sayı bunu belli eder. */}
            <TurkishUppercaseText style={styles.groupTitle}>
              {chosen.length > 0 ? `${group.title} · ${chosen.length} seçili` : group.title}
            </TurkishUppercaseText>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.scrollContent}
            >
              <View style={styles.row}>
                {group.items.map((label) => {
                  const active = chosen.includes(label);
                  return (
                    <TouchableOpacity
                      key={label}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: active }}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => onChange((prev) => toggleRoomTag(prev, group.key, label))}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  hint: { fontSize: 12, lineHeight: 17, color: "#6B7280", marginLeft: 2 },
  group: { marginTop: 14 },
  groupTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
    marginBottom: 8,
    marginLeft: 2,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  scrollContent: { paddingRight: 8 },
  row: { flexDirection: "row", paddingTop: 2, paddingBottom: 4, gap: 8, alignItems: "center" },
  chip: {
    minWidth: 112,
    height: 36,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8EDF3",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  chipActive: { backgroundColor: "#A34A38", borderColor: "#A34A38" },
  chipText: { color: "#6B7280", fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
});
