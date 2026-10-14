import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";

/* ================= CONFIG ================= */

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.6;
const PINCH_SENSITIVITY = 1.1;
const TOP_LIMIT = 40; // ⬅️ daha yukarı çıkamaz
const HIT_PADDING = 60;

/* ================= MODES ================= */

const MODES = [
  "black_fill",
  "primary_fill",
  "accent_fill",
  "plain_white",
  "plain_black",
  "white_fill",
];

const LOOKLIVE_LOCATION_RADIUS = 999;
const LOOKLIVE_LOCATION_PAD_X = 14;
const LOOKLIVE_LOCATION_PAD_Y = 9;

const MODE_STYLES = {
  plain_white: {
    bg: "transparent",
    text: "#fff",
    icon: "#fff",
    border: "rgba(255,255,255,0.76)",
    shadow: null,
    iconBg: "transparent",
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconPad: 0,
  },
  plain_black: {
    bg: "rgba(0,0,0,0.62)",
    text: "#FFFFFF",
    icon: "#FFFFFF",
    border: "rgba(255,255,255,0.12)",
    shadow: null,
    iconBg: "transparent",
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconPad: 0,
  },
  primary_fill: {
    bg: "rgba(10,132,255,0.94)",
    text: "#FFFFFF",
    icon: "#FFFFFF",
    border: "rgba(255,255,255,0.18)",
    shadow: null,
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconBg: "transparent",
    iconPad: 0,
  },
  accent_fill: {
    bg: "rgba(245,158,11,0.94)",
    text: "#1B1400",
    icon: "#1B1400",
    border: "rgba(255,214,10,0.24)",
    shadow: null,
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconBg: "transparent",
    iconPad: 0,
  },
  black_fill: {
    bg: "rgba(0,0,0,0.62)",
    text: "#FFFFFF",
    icon: "#FFFFFF",
    border: "rgba(255,255,255,0.12)",
    shadow: null,
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconBg: "transparent",
    iconPad: 0,
  },
  white_fill: {
    bg: "#FFFFFF",
    text: "#111827",
    icon: "#111827",
    border: "rgba(17,24,39,0.12)",
    shadow: null,
    radius: LOOKLIVE_LOCATION_RADIUS,
    padX: LOOKLIVE_LOCATION_PAD_X,
    padY: LOOKLIVE_LOCATION_PAD_Y,
    iconBg: "transparent",
    iconPad: 0,
  },

  // backward compatibility (old saved modes)
  dark: null,
  light: null,
  primary: null,
  accent: null,
  blue: null,
  orange: null,
  minimal_dark: null,
  minimal_light: null,
  minimal_outline: null,
  minimal_accent: null,
};

MODE_STYLES.dark = MODE_STYLES.black_fill;
MODE_STYLES.light = MODE_STYLES.white_fill;
MODE_STYLES.primary = MODE_STYLES.primary_fill;
MODE_STYLES.accent = MODE_STYLES.accent_fill;
MODE_STYLES.blue = MODE_STYLES.primary_fill;
MODE_STYLES.orange = MODE_STYLES.accent_fill;
MODE_STYLES.minimal_dark = MODE_STYLES.black_fill;
MODE_STYLES.minimal_light = MODE_STYLES.white_fill;
MODE_STYLES.minimal_outline = MODE_STYLES.accent_fill;
MODE_STYLES.minimal_accent = MODE_STYLES.primary_fill;
MODE_STYLES.midnight = MODE_STYLES.black_fill;
MODE_STYLES.badge = MODE_STYLES.black_fill;
MODE_STYLES.ghost = MODE_STYLES.plain_white;
MODE_STYLES.gold = MODE_STYLES.accent_fill;

/* ================= HELPERS ================= */

const clamp = (v, min, max) => Math.min(Math.max(v, min), max);
const MODE_ALIASES = {
  dark: "black_fill",
  light: "white_fill",
  primary: "primary_fill",
  accent: "accent_fill",
  blue: "primary_fill",
  orange: "accent_fill",
  minimal_dark: "black_fill",
  minimal_light: "white_fill",
  minimal_outline: "accent_fill",
  minimal_accent: "primary_fill",
  midnight: "black_fill",
  badge: "black_fill",
  ghost: "plain_white",
  gold: "accent_fill",
};

const normalizeModeKey = (sticker) => {
  const raw =
    sticker?.mode ||
    sticker?.style?.mode ||
    sticker?.variant ||
    sticker?.style?.variant ||
    "black_fill";
  if (MODE_ALIASES[raw]) return MODE_ALIASES[raw];
  return MODE_STYLES[raw] ? raw : "black_fill";
};

const distance = (a, b) => {
  const dx = a.pageX - b.pageX;
  const dy = a.pageY - b.pageY;
  return Math.sqrt(dx * dx + dy * dy);
};

/* ================= COMPONENT ================= */

export default function LocationSticker({
  sticker,               // { x, y, title }
  disabled = false,
  draggable = true,
  isActive,
  onRequestSelect,
  onRequestLayerSelect,
  onPressIn,
  onMove,                // (pos) => void (dragging)
  onMoveEnd,             // (pos) => void (release)
  onStyleChange,
  onDragStateChange,     // 🔒 parent sheet kilidi
  onSizeChange,
}) {
  /* ---------- animated ---------- */
  const pan = useRef(
    new Animated.ValueXY({ x: sticker.x, y: sticker.y })
  ).current;

  const scale = useRef(new Animated.Value(sticker?.scale ?? 1)).current;

  /* ---------- refs ---------- */
  const baseScale = useRef(sticker?.scale ?? 1);
  const startDistance = useRef(null);
  const isPinching = useRef(false);
  const lastPos = useRef({ x: sticker.x, y: sticker.y });
  const didPinch = useRef(false);

  /* ---------- ui ---------- */
  const [modeIndex, setModeIndex] = useState(() => {
    const initialMode = normalizeModeKey(sticker);
    const idx = MODES.indexOf(initialMode);
    return idx >= 0 ? idx : 0;
  });

  useEffect(() => {
    const nextMode = normalizeModeKey(sticker);
    const idx = MODES.indexOf(nextMode);
    if (idx >= 0 && idx !== modeIndex) setModeIndex(idx);
  }, [
    sticker?.mode,
    sticker?.style?.mode,
    sticker?.variant,
    sticker?.style?.variant,
    sticker,
    modeIndex,
  ]);

  useEffect(() => {
    if (typeof sticker?.scale === "number") {
      scale.setValue(sticker.scale);
      baseScale.current = sticker.scale;
    }
  }, [sticker?.scale, scale]);

  const modeKey = MODES[modeIndex] ?? MODES[0];
  const mode = MODE_STYLES[modeKey] ?? MODE_STYLES.dark;
  const { bg, text } = mode;
  const pressScale = useRef(new Animated.Value(1)).current;
  const combinedScale = useMemo(
    () => Animated.multiply(scale, pressScale),
    [scale, pressScale]
  );

  /* ================= PAN RESPONDER ================= */

  const panResponder = useRef(
    PanResponder.create({
      /* ⛔️ Parent ASLA responder olamaz */
      onStartShouldSetPanResponder: () => !disabled && draggable,
      onMoveShouldSetPanResponder: () => !disabled && draggable,
      onMoveShouldSetPanResponderCapture: () => !disabled && draggable,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,

      /* ---------- GRANT ---------- */
      onPanResponderGrant: (e) => {
        onDragStateChange?.(true);

        // ✌️ PINCH → SCALE
        if (e.nativeEvent.touches.length === 2) {
          const [t1, t2] = e.nativeEvent.touches;
          startDistance.current = distance(t1, t2);
          baseScale.current = scale.__getValue();
          isPinching.current = true;
          return;
        }

        // ✋ DRAG → NO JUMP
        const x = pan.x.__getValue();
        const y = pan.y.__getValue();
        lastPos.current = { x, y };

        pan.setOffset({ x, y });
        pan.setValue({ x: 0, y: 0 });
      },

      /* ---------- MOVE ---------- */
      onPanResponderMove: (e, g) => {
        // ✌️ PINCH
        if (e.nativeEvent.touches.length === 2 && isPinching.current) {
          const [t1, t2] = e.nativeEvent.touches;
          const d = distance(t1, t2);

          if (startDistance.current) {
            scale.setValue(
              clamp(
                baseScale.current * (d / startDistance.current) * PINCH_SENSITIVITY,
                MIN_SCALE,
                MAX_SCALE
              )
            );
            didPinch.current = true;
          }
          return;
        }

        // ✋ DRAG
        const nx = lastPos.current.x + g.dx * 0.9;
        const ny = lastPos.current.y + g.dy * 0.9;
        pan.setValue({ x: g.dx * 0.9, y: g.dy * 0.9 });
        onMove?.({ x: nx, y: ny });
      },

      /* ---------- RELEASE ---------- */
      onPanResponderRelease: () => {
        onDragStateChange?.(false);

        if (isPinching.current) {
          baseScale.current = scale.__getValue();
          startDistance.current = null;
          isPinching.current = false;
          if (didPinch.current) {
            onStyleChange?.({ scale: baseScale.current });
            didPinch.current = false;
          }
          return;
        }

        // 🔑 gerçek pozisyon
        pan.flattenOffset();

        let x = pan.x.__getValue();
        let y = pan.y.__getValue();

        // ⬅️ ÜST SINIR
        if (y < TOP_LIMIT) y = TOP_LIMIT;

        pan.setValue({ x, y });
        pan.setOffset({ x: 0, y: 0 });

        lastPos.current = { x, y };
        onMoveEnd?.({ x, y });
      },

      onPanResponderTerminate: () => {
        onDragStateChange?.(false);
        pan.flattenOffset();
        pan.setOffset({ x: 0, y: 0 });
      },
    })
  ).current;

  /* ================= RENDER ================= */

  const handlePress = () => {
    onRequestSelect?.();

    Animated.sequence([
      Animated.timing(pressScale, {
        toValue: 0.96,
        duration: 70,
        useNativeDriver: true,
      }),
      Animated.spring(pressScale, {
        toValue: 1,
        useNativeDriver: true,
        friction: 6,
        tension: 120,
      }),
    ]).start();

    if (!isActive) return;

    const nextIndex = (modeIndex + 1) % MODES.length;
    setModeIndex(nextIndex);
    onStyleChange?.({ mode: MODES[nextIndex] });
  };

  return (
    <Animated.View
      {...panResponder.panHandlers}
      pointerEvents={disabled ? "none" : "auto"}
      style={[
        styles.wrapper,
        {
          transform: [
            ...pan.getTranslateTransform(),
            { scale: combinedScale },
          ],
        },
        isActive && styles.wrapperActive,
      ]}
    >
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={onPressIn}
        onPress={handlePress}
        onLongPress={() => onRequestLayerSelect?.()}
        delayLongPress={200}
        style={styles.hitbox}
      >
        <View
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            onSizeChange?.({ width, height });
          }}
          style={[
            styles.sticker,
            {
              backgroundColor: bg,
              borderColor: mode.border ?? "transparent",
              borderWidth: mode.border ? 1 : 0,
              borderRadius: mode.radius ?? 14,
              paddingHorizontal: mode.padX ?? 12,
              paddingVertical: mode.padY ?? 6,
              shadowColor: mode.shadow ?? "transparent",
              shadowOpacity: mode.shadow ? 0.35 : 0,
              shadowRadius: mode.shadow ? 8 : 0,
              shadowOffset: { width: 0, height: 4 },
              elevation: mode.shadow ? 6 : 0,
            },
          ]}
        >
          <View style={styles.content}>
            <View
              style={[
                styles.iconBadge,
                {
                  backgroundColor: mode.iconBg ?? "transparent",
                  padding: mode.iconPad ?? 0,
                },
              ]}
            >
              <Ionicons
                name="location-outline"
                size={14}
                color={mode.icon ?? text}
              />
            </View>
            <Text style={[styles.text, { color: text }]} numberOfLines={1}>
              {sticker.title}
            </Text>
          </View>

        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    zIndex: 40,
  },
  wrapperActive: {
    zIndex: 80,
  },
  hitbox: {
    padding: HIT_PADDING,
    marginLeft: -HIT_PADDING,
    marginTop: -HIT_PADDING,
  },
  sticker: {
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBadge: {
    padding: 0,
    borderRadius: 12,
  },
  text: {
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 0.1,
    maxWidth: 180,
  },
});
