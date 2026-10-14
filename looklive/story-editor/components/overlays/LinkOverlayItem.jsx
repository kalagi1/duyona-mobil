import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

import TransformOverlayShell from "./TransformOverlayShell";

function LinkOverlayItem(props) {
  const { overlay } = props;
  const title = String(overlay?.link?.title || overlay?.link?.url || "Bağlantı");
  return (
    <TransformOverlayShell {...props}>
      {({ dragging, onLayout }) => (
        <View onLayout={onLayout} style={[styles.wrap, dragging && styles.wrapDragging]}>
          <Ionicons name="link-outline" size={14} color="#FFFFFF" />
          <Text numberOfLines={1} style={styles.label}>
            {title}
          </Text>
        </View>
      )}
    </TransformOverlayShell>
  );
}

const styles = StyleSheet.create({
  wrap: {
    maxWidth: 260,
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.62)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  wrapDragging: {
    opacity: 0.92,
  },
  label: {
    flexShrink: 1,
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
});

export default memo(LinkOverlayItem);
