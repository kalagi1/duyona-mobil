import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

function DeleteDropZone({ visible, active, bottomInset = 0 }) {
  if (!visible) return null;

  return (
    <View style={[styles.wrap, { bottom: Math.max(bottomInset, 0) + 18 }]} pointerEvents="none">
      <View style={styles.stack}>
        <View style={[styles.zone, active && styles.zoneActive]}>
          <Ionicons name="trash" size={18} color="#FFFFFF" />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
  },
  stack: {
    alignItems: "center",
  },
  zone: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: "rgba(220,38,38,0.9)",
    borderWidth: 1,
    borderColor: "rgba(254,202,202,0.42)",
    alignItems: "center",
    justifyContent: "center",
    transform: [{ scale: 1 }],
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  zoneActive: {
    backgroundColor: "rgba(239,68,68,0.98)",
    borderColor: "rgba(255,255,255,0.72)",
    transform: [{ scale: 1.06 }],
  },
});

export default memo(DeleteDropZone);
