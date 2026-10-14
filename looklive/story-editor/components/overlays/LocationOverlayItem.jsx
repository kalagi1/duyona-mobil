import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import LinearGradient from "react-native-linear-gradient";

import TransformOverlayShell from "./TransformOverlayShell";

function LocationOverlayItem(props) {
  const { overlay } = props;
  return (
    <TransformOverlayShell {...props}>
      {({ selected, onLayout }) => (
        <View onLayout={onLayout} style={[styles.wrap, selected && styles.wrapSelected]}>
          <LinearGradient
            colors={["rgba(255,255,255,0.96)", "rgba(255,255,255,0.82)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.badge}
          >
            <Text style={styles.pin}>📍</Text>
            <Text numberOfLines={1} style={styles.label}>
              {String(overlay?.location?.name || "Konum")}
            </Text>
          </LinearGradient>
        </View>
      )}
    </TransformOverlayShell>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 999,
  },
  wrapSelected: {
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.72)",
    shadowColor: "#000",
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  pin: {
    fontSize: 14,
  },
  label: {
    maxWidth: 180,
    fontSize: 15,
    fontWeight: "700",
    color: "#101828",
    letterSpacing: 0.1,
  },
});

export default memo(LocationOverlayItem);
