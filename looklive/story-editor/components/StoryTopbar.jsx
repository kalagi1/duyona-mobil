import React, { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

function StoryTopbar({
  onBack,
  uiMode = "idle",
  onUndoDraw,
  onClearDraw,
  onDoneDraw,
}) {
  return (
    <View pointerEvents="box-none" style={styles.header}>
      <Pressable onPress={onBack} hitSlop={12} style={styles.headerCircleButton}>
        <Ionicons name="close" size={26} color="#FFFFFF" />
      </Pressable>
      {uiMode === "drawing" ? (
        <View style={styles.actionsRow}>
          <Pressable onPress={onUndoDraw} hitSlop={12} style={styles.headerCircleButton}>
            <Ionicons name="arrow-undo" size={20} color="#FFFFFF" />
          </Pressable>
          <Pressable onPress={onClearDraw} hitSlop={12} style={styles.headerCircleButton}>
            <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
          </Pressable>
          <Pressable onPress={onDoneDraw} hitSlop={12} style={[styles.headerCircleButton, styles.headerDoneButton]}>
            <Ionicons name="checkmark" size={22} color="#111827" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 30,
    elevation: 30,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerCircleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 31,
    elevation: 31,
  },
  headerDoneButton: {
    backgroundColor: "#FFFFFF",
    borderColor: "rgba(255,255,255,0.28)",
  },
});

export default memo(StoryTopbar);
