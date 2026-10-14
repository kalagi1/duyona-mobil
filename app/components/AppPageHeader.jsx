import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, View } from "react-native";
import {
  APP_HEADER_HEIGHT,
  APP_HEADER_HORIZONTAL_PADDING,
  APP_HEADER_ICON_BUTTON_SIZE,
  AppHeaderIconButton,
} from "./AppHeader";

const PRIMARY = "#A34A38";

export default function AppPageHeader({
  left,
  rightActions = [],
  style,
  pillStyle,
  actionButtonStyle,
}) {
  const hasActions = Array.isArray(rightActions) && rightActions.length > 0;

  return (
    <View style={[styles.root, style]}>
      <View style={styles.leftWrap}>{left || <View style={styles.sidePlaceholder} />}</View>

      {hasActions ? (
        <View style={[styles.actionPill, pillStyle]}>
          {rightActions.map((item) => (
            <View
              key={item.key}
              style={styles.actionItem}
            >
              <AppHeaderIconButton
                icon={item.icon}
                onPress={item.onPress}
                color={item.color || "#5E6472"}
                size={item.size || 20}
                chromeless
                style={[styles.iconButton, actionButtonStyle]}
              >
                <View style={styles.iconWrap}>
                  <Ionicons name={item.icon} size={item.size || 20} color={item.color || "#5E6472"} />
                  {item.showDot ? <View style={styles.notifDot} /> : null}
                </View>
              </AppHeaderIconButton>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.sidePlaceholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: APP_HEADER_HEIGHT,
    paddingHorizontal: APP_HEADER_HORIZONTAL_PADDING,
  },
  leftWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  sidePlaceholder: {
    width: APP_HEADER_ICON_BUTTON_SIZE,
    height: APP_HEADER_ICON_BUTTON_SIZE,
  },
  actionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D8DDE7",
  },
  iconButton: {
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  actionItem: { position: "relative" },
  iconWrap: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
  notifDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: PRIMARY,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
});
