import React, { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

function StoryShareBar({
  canPublish,
  isPublishing,
  onSubmit,
  bottomInset = 0,
  leftAccessory = null,
  hidePrimary = false,
}) {
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(bottomInset, 10) }]}>
      {leftAccessory ? (
        <View style={[styles.leftAccessory, hidePrimary && styles.leftAccessoryFull]}>
          {leftAccessory}
        </View>
      ) : (
        <View style={[styles.spacer, hidePrimary && styles.spacerHidden]} />
      )}
      <Pressable
        onPress={onSubmit}
        disabled={hidePrimary || !canPublish || isPublishing}
        style={[
          styles.primaryButton,
          hidePrimary && styles.primaryButtonHidden,
          (!canPublish || isPublishing) && styles.primaryButtonDisabled,
        ]}
      >
        <Ionicons
          name="arrow-forward"
          size={20}
          color={!canPublish || isPublishing ? "rgba(255,255,255,0.42)" : "#FFFFFF"}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
    paddingTop: 10,
    flexDirection: "row",
    alignItems: "flex-end",
  },
  leftAccessory: {
    flex: 1,
    marginRight: 10,
  },
  leftAccessoryFull: {
    marginRight: 0,
  },
  spacer: {
    flex: 1,
  },
  spacerHidden: {
    flex: 0,
  },
  primaryButton: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  primaryButtonDisabled: {
    backgroundColor: "rgba(37,99,235,0.28)",
  },
  primaryButtonHidden: {
    opacity: 0,
    width: 0,
    marginLeft: 0,
    borderWidth: 0,
  },
});

export default memo(StoryShareBar);
