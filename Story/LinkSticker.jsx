import React, { useEffect, useMemo, useRef } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

const clamp = (v, min, max) => Math.max(min, Math.min(v, max));

const MODES = [
  "plain_white",
  "plain_black",
  "black_fill",
  "white_fill",
  "primary_fill",
  "accent_fill",
];

const BRAND_PRIMARY = "#3C64B4";
const BRAND_ACCENT = "#d4b37c";

const MODE_STYLES = {
  plain_white: {
    bg: "transparent",
    text: "#fff",
    icon: "#fff",
    radius: 10,
    padX: 10,
    padY: 6,
  },
  plain_black: {
    bg: "transparent",
    text: "#111827",
    icon: "#111827",
    radius: 10,
    padX: 10,
    padY: 6,
  },
  black_fill: {
    bg: "#000000",
    text: "#FFFFFF",
    icon: "#FFFFFF",
    radius: 14,
    padX: 12,
    padY: 8,
  },
  white_fill: {
    bg: "#FFFFFF",
    text: "#111827",
    icon: "#111827",
    radius: 14,
    padX: 12,
    padY: 8,
  },
  primary_fill: {
    bg: BRAND_PRIMARY,
    text: "#FFFFFF",
    icon: "#FFFFFF",
    radius: 14,
    padX: 12,
    padY: 8,
  },
  accent_fill: {
    bg: BRAND_ACCENT,
    text: "#FFFFFF",
    icon: "#FFFFFF",
    radius: 14,
    padX: 12,
    padY: 8,
  },
};

export default function LinkSticker({
  sticker,
  disabled = false,
  isActive = false,
  screen,
  headerHeight = 0,
  onRequestSelect,
  onRequestLayerSelect,
  onMove,
  onMoveEnd,
  onDragStateChange,
  onRequestRemove,
  onSizeChange,
  onCycleMode,
}) {
  const startX = Number.isFinite(sticker?.x) ? sticker.x : 16;
  const startY = Number.isFinite(sticker?.y) ? sticker.y : headerHeight + 40;

  const pan = useRef(new Animated.ValueXY({ x: startX, y: startY })).current;
  const lastPos = useRef({ x: startX, y: startY });
  const pressStartRef = useRef(0);
  const didMoveRef = useRef(false);

  useEffect(() => {
    const nextX = Number.isFinite(sticker?.x) ? sticker.x : 16;
    const nextY = Number.isFinite(sticker?.y) ? sticker.y : headerHeight + 40;
    pan.setValue({ x: nextX, y: nextY });
    lastPos.current = { x: nextX, y: nextY };
  }, [headerHeight, pan, sticker?.x, sticker?.y]);

  const modeKey = MODES.includes(sticker?.mode) ? sticker.mode : "black_fill";
  const palette = useMemo(
    () => MODE_STYLES[modeKey] || MODE_STYLES.black_fill,
    [modeKey]
  );

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponderCapture: () => !disabled,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        pressStartRef.current = Date.now();
        didMoveRef.current = false;
        onRequestSelect?.();
        onDragStateChange?.(true);

        const x = pan.x.__getValue();
        const y = pan.y.__getValue();
        lastPos.current = { x, y };
        pan.setOffset({ x, y });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: (_, g) => {
        const nextX = lastPos.current.x + g.dx * 0.9;
        const nextY = lastPos.current.y + g.dy * 0.9;
        if (Math.abs(g.dx) > 2 || Math.abs(g.dy) > 2) {
          didMoveRef.current = true;
        }

        const maxX = Math.max(
          16,
          (screen?.width || 0) - (sticker?.size?.width || 220) - 16
        );
        const maxY = Math.max(
          headerHeight + 12,
          (screen?.height || 0) - (sticker?.size?.height || 42) - 130
        );

        const clampedX = clamp(nextX, 16, maxX);
        const clampedY = clamp(nextY, headerHeight + 12, maxY);
        pan.setValue({ x: g.dx * 0.9, y: g.dy * 0.9 });
        onMove?.({ x: clampedX, y: clampedY });
      },
      onPanResponderRelease: (_, g) => {
        pan.flattenOffset();
        pan.stopAnimation((v) => {
          lastPos.current = { x: v.x, y: v.y };
          onMoveEnd?.({ x: v.x, y: v.y });
        });

        const duration = Date.now() - pressStartRef.current;
        const travel = Math.sqrt(g.dx * g.dx + g.dy * g.dy);
        const isTap = travel < 7 && !didMoveRef.current;
        if (isTap) {
          if (duration >= 480) {
            onRequestLayerSelect?.();
          } else {
            onCycleMode?.();
          }
        }

        onDragStateChange?.(false);
      },
      onPanResponderTerminate: () => {
        onDragStateChange?.(false);
      },
    })
  ).current;

  return (
    <Animated.View
      style={[
        styles.wrap,
        { transform: pan.getTranslateTransform() },
        isActive && styles.wrapActive,
      ]}
      {...panResponder.panHandlers}
    >
      <View
        style={[
          styles.badge,
          {
            backgroundColor: palette.bg,
            borderRadius: palette.radius,
            paddingHorizontal: palette.padX,
            paddingVertical: palette.padY,
          },
        ]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          onSizeChange?.({ width, height });
        }}
      >
        <Ionicons name="link-outline" size={14} color={palette.icon} />
        <Text numberOfLines={1} style={[styles.text, { color: palette.text }]}>
          {sticker?.label || sticker?.url || "Baglanti"}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    zIndex: 56,
  },
  wrapActive: {
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  badge: {
    maxWidth: 300,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
  },
  text: {
    fontSize: 12,
    fontWeight: "600",
    includeFontPadding: false,
    flexShrink: 1,
  },
});
