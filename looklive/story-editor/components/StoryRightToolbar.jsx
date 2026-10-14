import React, { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

function ToolButton({ icon, label, onPress, active = false, disabled = false }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.toolButton,
        active && styles.toolButtonActive,
        disabled && styles.toolButtonDisabled,
      ]}
    >
      <Ionicons name={icon} size={18} color="#FFFFFF" />
      <Text style={styles.toolLabel}>{label}</Text>
    </Pressable>
  );
}

function StoryRightToolbar({
  mediaReady,
  uiMode,
  showLayout = false,
  onOpenText,
  onOpenMallPicker,
  onOpenLink,
  onOpenDraw,
  onOpenLayout,
  onSave,
  isSaving = false,
}) {
  return (
    <View style={styles.toolbar}>
      <ToolButton icon="text-outline" label="Text" onPress={onOpenText} disabled={!mediaReady} />
      <ToolButton
        icon="location-outline"
        label="AVM"
        onPress={onOpenMallPicker}
        disabled={!mediaReady}
        active={uiMode === "mall-picker"}
      />
      <ToolButton icon="link-outline" label="Link" onPress={onOpenLink} disabled={!mediaReady} />
      {showLayout ? (
        <ToolButton
          icon="grid-outline"
          label="Grid"
          onPress={onOpenLayout}
          disabled={!mediaReady}
          active={uiMode === "layout"}
        />
      ) : null}
      <ToolButton
        icon="brush-outline"
        label="Çiz"
        onPress={onOpenDraw}
        disabled={!mediaReady}
        active={uiMode === "drawing"}
      />
      {onSave ? (
        <ToolButton
          icon={isSaving ? "hourglass-outline" : "download-outline"}
          label="Kaydet"
          onPress={onSave}
          disabled={!mediaReady || isSaving}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    position: "absolute",
    right: 14,
    top: 104,
    gap: 12,
    alignItems: "flex-end",
  },
  toolButton: {
    width: 58,
    minHeight: 58,
    borderRadius: 29,
    backgroundColor: "rgba(0,0,0,0.42)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 8,
  },
  toolButtonActive: {
    backgroundColor: "rgba(245,158,11,0.24)",
    borderColor: "rgba(252,211,77,0.48)",
  },
  toolButtonDisabled: {
    opacity: 0.42,
  },
  toolLabel: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
});

export default memo(StoryRightToolbar);
