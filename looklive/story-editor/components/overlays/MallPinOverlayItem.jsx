import React, { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

import TransformOverlayShell from "./TransformOverlayShell";

const getVariantTheme = (variant) => {
  switch (variant) {
    case "purple":
      return {
        backgroundColor: "rgba(124,58,237,0.94)",
        borderColor: "rgba(255,255,255,0.18)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
        outlined: false,
      };
    case "gold":
      return {
        backgroundColor: "rgba(245,158,11,0.94)",
        borderColor: "rgba(255,214,10,0.24)",
        textColor: "#1B1400",
        iconColor: "#1B1400",
        outlined: false,
      };
    case "ghost":
      return {
        backgroundColor: "transparent",
        borderColor: "rgba(255,255,255,0.76)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
        outlined: true,
      };
    case "blue":
      return {
        backgroundColor: "rgba(10,132,255,0.94)",
        borderColor: "rgba(255,255,255,0.18)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
        outlined: false,
      };
    case "midnight":
    default:
      return {
        backgroundColor: "rgba(0,0,0,0.62)",
        borderColor: "rgba(255,255,255,0.12)",
        textColor: "#FFFFFF",
        iconColor: "#FFFFFF",
        outlined: false,
      };
  }
};

function MallPinOverlayItem(props) {
  const { overlay } = props;
  const variant = overlay?.style?.variant || "midnight";
  const label = String(overlay?.mall?.pinLabel || overlay?.mall?.name || "AVM");
  const theme = useMemo(() => getVariantTheme(variant), [variant]);

  return (
    <TransformOverlayShell {...props}>
      {({ dragging, onLayout }) => (
        <View onLayout={onLayout} style={[styles.wrap, dragging && styles.wrapDragging]}>
          <View
            style={[
              styles.badge,
              {
                borderColor: theme.borderColor,
                backgroundColor: theme.backgroundColor,
              },
            ]}
          >
            <Ionicons name="location-outline" size={14} color={theme.iconColor} />
            <Text
              numberOfLines={1}
              style={[
                styles.badgeLabel,
                {
                  color: theme.textColor,
                },
              ]}
            >
              {label}
            </Text>
          </View>
        </View>
      )}
    </TransformOverlayShell>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 999,
  },
  wrapDragging: {
    opacity: 0.92,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeLabel: {
    maxWidth: 180,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.1,
  },
});

export default memo(MallPinOverlayItem);
