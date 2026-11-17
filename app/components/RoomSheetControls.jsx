import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { ROOM_COLORS } from "../src/theme/roomAppearance";

export function RoomSheetBackdrop({ onClose, disabled = false, style = undefined }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Paneli kapat"
      disabled={disabled}
      onPress={onClose}
      style={[StyleSheet.absoluteFill, style]}
    />
  );
}

export function RoomSheetHeader({ title, subtitle = undefined, onClose, disabled = false }) {
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
      !disabled && dy > 8 && dy > Math.abs(dx) * 1.4,
    onPanResponderRelease: (_, { dx, dy, vy }) => {
      const downward = dy > Math.abs(dx) * 1.4;
      if (!disabled && downward && (dy >= 48 || (dy >= 20 && vy > 0.5))) onClose();
    },
  }), [disabled, onClose]);

  return (
    <View style={styles.header} {...swipe.panHandlers}>
      <View accessible={false} style={styles.grabArea}>
        <View style={[styles.handle, disabled && styles.disabled]} />
      </View>
      <View style={styles.row}>
        <View style={styles.copy}>
          {title ? <Text accessibilityRole="header" style={styles.title}>{title}</Text> : null}
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Kapat"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onClose}
          style={({ pressed }) => [styles.close, pressed && styles.pressed, disabled && styles.disabled]}
        >
          <View style={styles.closeIcon}>
            <Ionicons name="close" size={17} color={ROOM_COLORS.muted} />
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ROOM_COLORS.border },
  grabArea: { height: 20, alignItems: "center", justifyContent: "center" },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: ROOM_COLORS.handle,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 17, fontWeight: "700", color: ROOM_COLORS.text },
  subtitle: { fontSize: 13, lineHeight: 18, color: ROOM_COLORS.muted },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  closeIcon: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: ROOM_COLORS.tint,
  },
  pressed: { opacity: 0.72 },
  disabled: { opacity: 0.5 },
});
