import React, { memo, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import LinearGradient from "react-native-linear-gradient";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

const MIN_SCALE = 0.72;
const MAX_SCALE = 2.4;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

function clampCenter({ x, y, scale, badgeWidth, badgeHeight, canvasWidth, canvasHeight }) {
  "worklet";
  const halfWidth = ((badgeWidth || 0) * scale) / 2;
  const halfHeight = ((badgeHeight || 0) * scale) / 2;
  return {
    x: clamp(x, halfWidth, Math.max(halfWidth, canvasWidth - halfWidth)),
    y: clamp(y, halfHeight, Math.max(halfHeight, canvasHeight - halfHeight)),
  };
}

function LocationBadgeOverlay({
  overlay,
  canvasSize,
  selected = false,
  onSelect,
  onChange,
}) {
  const [badgeSize, setBadgeSize] = useState({ width: 182, height: 50 });
  const canvasWidth = Math.max(1, Number(canvasSize?.width || 0));
  const canvasHeight = Math.max(1, Number(canvasSize?.height || 0));

  const translateX = useSharedValue((overlay?.position?.x ?? 0.5) * canvasWidth);
  const translateY = useSharedValue((overlay?.position?.y ?? 0.3) * canvasHeight);
  const scale = useSharedValue(Number(overlay?.scale || 1) || 1);
  const rotation = useSharedValue(Number(overlay?.rotation || 0) || 0);
  const startX = useSharedValue(translateX.value);
  const startY = useSharedValue(translateY.value);
  const startScale = useSharedValue(scale.value);
  const startRotation = useSharedValue(rotation.value);
  const isDragging = useSharedValue(0);
  const badgeWidthSV = useSharedValue(badgeSize.width);
  const badgeHeightSV = useSharedValue(badgeSize.height);

  useEffect(() => {
    const nextX = (overlay?.position?.x ?? 0.5) * canvasWidth;
    const nextY = (overlay?.position?.y ?? 0.3) * canvasHeight;
    translateX.value = nextX;
    translateY.value = nextY;
    scale.value = Number(overlay?.scale || 1) || 1;
    rotation.value = Number(overlay?.rotation || 0) || 0;
  }, [
    canvasHeight,
    canvasWidth,
    overlay?.position?.x,
    overlay?.position?.y,
    overlay?.rotation,
    overlay?.scale,
    rotation,
    scale,
    translateX,
    translateY,
  ]);

  useEffect(() => {
    badgeWidthSV.value = badgeSize.width;
    badgeHeightSV.value = badgeSize.height;
  }, [badgeHeightSV, badgeSize.height, badgeSize.width, badgeWidthSV]);

  const commitOverlay = useMemo(
    () => (nextX, nextY, nextScale, nextRotation) => {
      if (!overlay?.id || !onChange) return;
      onChange(overlay.id, {
        position: {
          x: clamp(nextX / canvasWidth, 0, 1),
          y: clamp(nextY / canvasHeight, 0, 1),
        },
        scale: clamp(nextScale, MIN_SCALE, MAX_SCALE),
        rotation: nextRotation,
      });
    },
    [canvasHeight, canvasWidth, onChange, overlay?.id]
  );

  const panGesture = Gesture.Pan()
    .onBegin(() => {
      startX.value = translateX.value;
      startY.value = translateY.value;
      isDragging.value = 1;
      if (onSelect && overlay?.id) {
        runOnJS(onSelect)(overlay.id);
      }
    })
    .onUpdate((event) => {
      const next = clampCenter({
        x: startX.value + event.translationX,
        y: startY.value + event.translationY,
        scale: scale.value,
        badgeWidth: badgeWidthSV.value,
        badgeHeight: badgeHeightSV.value,
        canvasWidth,
        canvasHeight,
      });
      translateX.value = next.x;
      translateY.value = next.y;
    })
    .onFinalize(() => {
      isDragging.value = 0;
      runOnJS(commitOverlay)(
        translateX.value,
        translateY.value,
        scale.value,
        rotation.value
      );
    });

  const pinchGesture = Gesture.Pinch()
    .onBegin(() => {
      startScale.value = scale.value;
      if (onSelect && overlay?.id) {
        runOnJS(onSelect)(overlay.id);
      }
    })
    .onUpdate((event) => {
      const nextScale = clamp(startScale.value * event.scale, MIN_SCALE, MAX_SCALE);
      scale.value = nextScale;
      const clampedCenter = clampCenter({
        x: translateX.value,
        y: translateY.value,
        scale: nextScale,
        badgeWidth: badgeWidthSV.value,
        badgeHeight: badgeHeightSV.value,
        canvasWidth,
        canvasHeight,
      });
      translateX.value = clampedCenter.x;
      translateY.value = clampedCenter.y;
    })
    .onFinalize(() => {
      runOnJS(commitOverlay)(
        translateX.value,
        translateY.value,
        scale.value,
        rotation.value
      );
    });

  const rotationGesture = Gesture.Rotation()
    .onBegin(() => {
      startRotation.value = rotation.value;
      if (onSelect && overlay?.id) {
        runOnJS(onSelect)(overlay.id);
      }
    })
    .onUpdate((event) => {
      rotation.value = startRotation.value + event.rotation;
    })
    .onFinalize(() => {
      runOnJS(commitOverlay)(
        translateX.value,
        translateY.value,
        scale.value,
        rotation.value
      );
    });

  const tapGesture = Gesture.Tap().onEnd(() => {
    if (onSelect && overlay?.id) {
      runOnJS(onSelect)(overlay.id);
    }
  });

  const gesture = Gesture.Simultaneous(
    tapGesture,
    panGesture,
    pinchGesture,
    rotationGesture
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value - badgeWidthSV.value / 2 },
      { translateY: translateY.value - badgeHeightSV.value / 2 },
      { scale: scale.value },
      { rotateZ: `${rotation.value}rad` },
    ],
    opacity: isDragging.value ? 0.84 : 1,
  }));

  const handleLayout = (event) => {
    const { width, height } = event.nativeEvent.layout || {};
    if (!width || !height) return;
    setBadgeSize((prev) =>
      prev.width === width && prev.height === height ? prev : { width, height }
    );
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        style={[
          styles.wrap,
          animatedStyle,
          selected ? styles.wrapSelected : null,
        ]}
      >
        <View onLayout={handleLayout} style={styles.measureWrap}>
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
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  wrapSelected: {
    shadowColor: "#FFFFFF",
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
  },
  measureWrap: {
    borderRadius: 999,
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

export default memo(LocationBadgeOverlay);
