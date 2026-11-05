import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { PanResponder, StyleSheet, TouchableOpacity, View } from "react-native";

// Only claim deliberate horizontal drags; vertical scrolling and child taps stay intact.
export default function SwipeDeleteMessage({ children, open, onOpen, onClose, onDelete, disabled, mine }) {
  const canDelete = Boolean(mine) && !disabled;
  const responder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
      canDelete && Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.8 && (dx > 0 || open),
    onPanResponderRelease: (_, { dx }) => {
      if (dx > 36) onOpen();
      else if (dx < -24) onClose();
    },
    onPanResponderTerminationRequest: () => true,
  }), [canDelete, open, onOpen, onClose]);

  return <View style={styles.row}>
    <View style={styles.content} {...responder.panHandlers}>{children}</View>
    {open && canDelete && <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Mesajı sil"
      onPress={onDelete}
      style={styles.remove}
      activeOpacity={0.75}
    >
      <Ionicons name="trash-outline" size={22} color="#fff" />
    </TouchableOpacity>}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  content: { flex: 1, minWidth: 0 },
  remove: { width: 46, height: 46, marginLeft: 8, borderRadius: 15, backgroundColor: "#E74747", alignItems: "center", justifyContent: "center" },
});
