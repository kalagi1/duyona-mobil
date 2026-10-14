import React, { useCallback, useEffect, useMemo } from "react";
import { Image as RNImage, StyleSheet } from "react-native";
import { Image as ExpoImage } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Video from "react-native-video";
import { ColorMatrix } from "react-native-color-matrix-image-filters";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/* ================= CONFIG ================= */

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const SNAP_TO_ONE_THRESHOLD = 1.02;
const SPRING_CFG = {
  damping: 14,
  stiffness: 320,
  mass: 0.22,
};
const clamp = (v, min, max) => {
  "worklet";
  return Math.min(Math.max(v, min), max);
};

const DOUBLE_TAP_DURATION = 110;
const RESET_DURATION = 90;

const shouldUseNativeImage = (value) => {
  const uri = String(value || "").toLowerCase();
  if (!uri) return false;
  return (
    uri.startsWith("ph:") ||
    uri.startsWith("assets-library:")
  );
};

/* ================= COMPONENT ================= */

export default function MediaZoomView({
  uri,
  mediaType = "image",
  resizeMode,
  gesturesEnabled = true,
  onVideoLoad,
  muted = false,
  rate = 1,
  zoomSensitivity = 1,
  manualScale = 1,
  initialTranslateX = 0,
  initialTranslateY = 0,
  initialRotation = 0,
  minScale = MIN_SCALE,
  maxScale = MAX_SCALE,
  doubleTapScale = 2,
  freePan = false,
  panRequiresTwoFingers = false,
  resetOnGestureEnd = false,
  onSingleTap,
  onHorizontalSwipe,
  filterMatrix = null,
  containerStyle,
  mediaStyle,
  paused = false,
  onMediaLoadStart,
  onMediaReady,
  onZoomStateChange,
  onTransformCommit,
}) {
  const useNativeImage = shouldUseNativeImage(uri);
  const imageSource = useMemo(() => (uri ? { uri } : null), [uri]);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const rotation = useSharedValue(0);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const savedRotation = useSharedValue(0);
  const lastPointerCount = useSharedValue(1);

  const onLayout = useCallback((e) => {
    width.value = e.nativeEvent.layout.width;
    height.value = e.nativeEvent.layout.height;
  }, [width, height]);

  const emitTransformCommit = useCallback(
    (nextScale, nextTranslateX, nextTranslateY, nextRotation) => {
      onTransformCommit?.({
        scale: nextScale,
        translateX: nextTranslateX,
        translateY: nextTranslateY,
        rotation: nextRotation,
      });
    },
    [onTransformCommit]
  );

  const animateResetTransform = () => {
    "worklet";
    scale.value = withSpring(minScale, SPRING_CFG);
    translateX.value = withSpring(0, SPRING_CFG);
    translateY.value = withSpring(0, SPRING_CFG);
    rotation.value = withSpring(0, SPRING_CFG);
    savedScale.value = minScale;
    savedX.value = 0;
    savedY.value = 0;
    savedRotation.value = 0;
    runOnJS(emitTransformCommit)(minScale, 0, 0, 0);
  };

  const clampTranslate = useCallback((x, y, currentScale) => {
    "worklet";
    if (freePan) {
      return { x, y };
    }
    if (currentScale <= minScale) {
      return { x: 0, y: 0 };
    }
    const extra = 0.28; // instagram hissi için hafif esneme payı
    const maxX = (width.value * (currentScale - minScale)) / 2 + width.value * extra;
    const maxY = (height.value * (currentScale - minScale)) / 2 + height.value * extra;
    return {
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
    };
  }, [freePan, height, minScale, width]);

  const pan = Gesture.Pan()
    .enabled(gesturesEnabled && !panRequiresTwoFingers)
    .averageTouches(true)
    .onStart((e) => {
      cancelAnimation(translateX);
      cancelAnimation(translateY);
      panStartX.value = translateX.value;
      panStartY.value = translateY.value;
      lastPointerCount.value = Number(e?.numberOfPointers || 1) || 1;
    })
    .onUpdate((e) => {
      lastPointerCount.value = Number(e?.numberOfPointers || lastPointerCount.value || 1) || 1;
      const baseScaleFloor = Math.max(minScale, 1);
      if (scale.value <= baseScaleFloor + 0.02) {
        translateX.value = 0;
        translateY.value = 0;
        return;
      }
      if (panRequiresTwoFingers && lastPointerCount.value < 2) {
        translateX.value = 0;
        translateY.value = 0;
        return;
      }
      if (!freePan && scale.value <= minScale) return;
      const nextX = panStartX.value + e.translationX;
      const nextY = panStartY.value + e.translationY;
      const bounded = clampTranslate(nextX, nextY, scale.value);
      translateX.value = bounded.x;
      translateY.value = bounded.y;
    })
    .onEnd((e) => {
      if (resetOnGestureEnd && scale.value > minScale + 0.01) {
        animateResetTransform();
        return;
      }
      if (
        typeof onHorizontalSwipe === "function" &&
        !panRequiresTwoFingers &&
        scale.value <= Math.max(minScale, 1.35)
      ) {
        const absX = Math.abs(e.translationX || 0);
        const absY = Math.abs(e.translationY || 0);
        if (absX > 14 && absX > absY * 1.02) {
          runOnJS(onHorizontalSwipe)((e.translationX || 0) < 0 ? 1 : -1);
          translateX.value = withSpring(0, SPRING_CFG);
          translateY.value = withSpring(0, SPRING_CFG);
          runOnJS(emitTransformCommit)(scale.value, 0, 0, rotation.value);
          return;
        }
      }
      if (panRequiresTwoFingers && lastPointerCount.value < 2) {
        translateX.value = withSpring(0, SPRING_CFG);
        translateY.value = withSpring(0, SPRING_CFG);
        runOnJS(emitTransformCommit)(scale.value, 0, 0, rotation.value);
        return;
      }
      if (freePan) {
        runOnJS(emitTransformCommit)(
          scale.value,
          translateX.value,
          translateY.value,
          rotation.value
        );
        return;
      }
      const bounded = clampTranslate(translateX.value, translateY.value, scale.value);
      translateX.value = withSpring(bounded.x, SPRING_CFG);
      translateY.value = withSpring(bounded.y, SPRING_CFG);
      runOnJS(emitTransformCommit)(scale.value, bounded.x, bounded.y, rotation.value);
    });

  const swipePan = Gesture.Pan()
    .enabled(
      gesturesEnabled &&
        !!onHorizontalSwipe &&
        panRequiresTwoFingers
    )
    .maxPointers(1)
    .onEnd((e) => {
      const absX = Math.abs(e.translationX || 0);
      const absY = Math.abs(e.translationY || 0);
      if (absX > 14 && absX > absY * 1.02) {
        runOnJS(onHorizontalSwipe)((e.translationX || 0) < 0 ? 1 : -1);
      }
    });

  const pinch = Gesture.Pinch()
    .enabled(gesturesEnabled)
    .onBegin(() => {
      cancelAnimation(scale);
      cancelAnimation(translateX);
      cancelAnimation(translateY);
      cancelAnimation(rotation);
      savedScale.value = scale.value;
      savedRotation.value = rotation.value;
    })
    .onUpdate((e) => {
      const normalizedScale = 1 + (e.scale - 1) * zoomSensitivity;
      const nextScale = clamp(
        savedScale.value * normalizedScale,
        minScale,
        maxScale
      );
      // current transform bazlı ratio: pan + pinch aynı anda akıcı çalışır
      const currentScale = Math.max(scale.value, minScale);
      const ratio = nextScale / currentScale;
      const cx = width.value / 2;
      const cy = height.value / 2;
      const fx = e.focalX - cx;
      const fy = e.focalY - cy;
      const nextX = translateX.value * ratio + fx * (1 - ratio);
      const nextY = translateY.value * ratio + fy * (1 - ratio);
      if (!Number.isFinite(nextX) || !Number.isFinite(nextY) || !Number.isFinite(nextScale)) {
        return;
      }
      const bounded = clampTranslate(nextX, nextY, nextScale);
      translateX.value = bounded.x;
      translateY.value = bounded.y;
      scale.value = nextScale;
    })
    .onEnd(() => {
      if (resetOnGestureEnd) {
        animateResetTransform();
        return;
      }
      if (scale.value <= minScale + (SNAP_TO_ONE_THRESHOLD - 1)) {
        scale.value = withSpring(minScale, SPRING_CFG);
        translateX.value = withSpring(0, SPRING_CFG);
        translateY.value = withSpring(0, SPRING_CFG);
        runOnJS(emitTransformCommit)(minScale, 0, 0, rotation.value);
      } else {
        if (freePan) {
          runOnJS(emitTransformCommit)(
            scale.value,
            translateX.value,
            translateY.value,
            rotation.value
          );
          return;
        }
        const bounded = clampTranslate(translateX.value, translateY.value, scale.value);
        translateX.value = withSpring(bounded.x, SPRING_CFG);
        translateY.value = withSpring(bounded.y, SPRING_CFG);
        runOnJS(emitTransformCommit)(scale.value, bounded.x, bounded.y, rotation.value);
      }
      savedScale.value = scale.value;
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });
  const rotate = Gesture.Rotation()
    .enabled(gesturesEnabled)
    .onBegin(() => {
      cancelAnimation(rotation);
      savedRotation.value = rotation.value;
    })
    .onUpdate((e) => {
      rotation.value = savedRotation.value + e.rotation;
    })
    .onEnd(() => {
      runOnJS(emitTransformCommit)(
        scale.value,
        translateX.value,
        translateY.value,
        rotation.value
      );
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(250)
    .enabled(gesturesEnabled)
    .onStart((e) => {
      const targetScale = scale.value > minScale + 0.7 ? minScale : doubleTapScale;
      const cx = width.value / 2;
      const cy = height.value / 2;
      const fx = e.x - cx;
      const fy = e.y - cy;
      const ratio = targetScale / Math.max(scale.value, minScale);
      const nextX = translateX.value * ratio + fx * (1 - ratio);
      const nextY = translateY.value * ratio + fy * (1 - ratio);
      const bounded = clampTranslate(nextX, nextY, targetScale);
      scale.value = withTiming(targetScale, { duration: DOUBLE_TAP_DURATION });
      translateX.value = withTiming(
        targetScale === minScale ? 0 : bounded.x,
        { duration: DOUBLE_TAP_DURATION }
      );
      translateY.value = withTiming(
        targetScale === minScale ? 0 : bounded.y,
        { duration: DOUBLE_TAP_DURATION }
      );
      if (targetScale === minScale) {
        rotation.value = withTiming(0, { duration: DOUBLE_TAP_DURATION });
      }
      savedScale.value = targetScale;
      runOnJS(emitTransformCommit)(
        targetScale,
        targetScale === minScale ? 0 : bounded.x,
        targetScale === minScale ? 0 : bounded.y,
        targetScale === minScale ? 0 : rotation.value
      );
    });
  const singleTap = Gesture.Tap()
    .numberOfTaps(1)
    .maxDuration(220)
    .maxDistance(8)
    .enabled(gesturesEnabled)
    .onEnd((_e, success) => {
      if (!success || !onSingleTap) return;
      runOnJS(onSingleTap)();
    });
  const gesture = Gesture.Exclusive(
    doubleTap,
    singleTap,
    Gesture.Simultaneous(pan, swipePan, pinch, rotate)
  );

  useEffect(() => {
    const clampedManualScale = clamp(manualScale, minScale, maxScale);
    scale.value = withTiming(clampedManualScale, { duration: RESET_DURATION });
    if (clampedManualScale <= minScale) {
      translateX.value = withTiming(0, { duration: RESET_DURATION });
      translateY.value = withTiming(0, { duration: RESET_DURATION });
      rotation.value = withTiming(0, { duration: RESET_DURATION });
    } else {
      const bounded = clampTranslate(
        translateX.value,
        translateY.value,
        clampedManualScale
      );
      translateX.value = withTiming(bounded.x, { duration: RESET_DURATION });
      translateY.value = withTiming(bounded.y, { duration: RESET_DURATION });
    }
    savedScale.value = clampedManualScale;
  }, [
    clampTranslate,
    manualScale,
    minScale,
    maxScale,
    savedScale,
    scale,
    translateX,
    translateY,
    rotation,
  ]);

  useAnimatedReaction(
    () => scale.value > Math.max(minScale, 1) + 0.02,
    (zoomed, prev) => {
      if (zoomed === prev || !onZoomStateChange) return;
      runOnJS(onZoomStateChange)(zoomed);
    },
    [minScale, onZoomStateChange]
  );

  useEffect(() => {
    // Yeni medya seçildiğinde önceki pan/zoom state'i taşınmasın.
    const initialScale = clamp(manualScale, minScale, maxScale);
    const nextTranslateX = Number(initialTranslateX || 0) || 0;
    const nextTranslateY = Number(initialTranslateY || 0) || 0;
    const nextRotation = Number(initialRotation || 0) || 0;
    scale.value = withTiming(initialScale, { duration: RESET_DURATION });
    translateX.value = withTiming(nextTranslateX, { duration: RESET_DURATION });
    translateY.value = withTiming(nextTranslateY, { duration: RESET_DURATION });
    rotation.value = withTiming(nextRotation, { duration: RESET_DURATION });
    savedScale.value = initialScale;
    savedX.value = nextTranslateX;
    savedY.value = nextTranslateY;
    savedRotation.value = nextRotation;
  }, [
    uri,
    mediaType,
    resizeMode,
    manualScale,
    initialTranslateX,
    initialTranslateY,
    initialRotation,
    minScale,
    maxScale,
    scale,
    translateX,
    translateY,
    rotation,
    savedScale,
    savedX,
    savedY,
    savedRotation,
    resetOnGestureEnd,
  ]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotateZ: `${rotation.value}rad` },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        onLayout={onLayout}
        style={[styles.container, containerStyle, animatedStyle]}
      >
        {String(mediaType || "").toLowerCase().startsWith("video") ? (
          <Video
            source={{ uri }}
            style={[styles.media, mediaStyle]}
            resizeMode={resizeMode || "contain"}
            repeat
            paused={paused}
            muted={muted}
            rate={rate}
            onLoadStart={onMediaLoadStart}
            onLoad={(meta) => {
              onVideoLoad?.(meta);
              const durationSeconds = Number(meta?.duration || 0);
              onMediaReady?.({
                durationMs:
                  durationSeconds > 0 ? Math.round(durationSeconds * 1000) : null,
              });
            }}
            onError={() => {
              onMediaReady?.();
            }}
          />
        ) : (
          filterMatrix ? (
            <ColorMatrix matrix={filterMatrix} style={styles.media}>
              {useNativeImage ? (
                <RNImage
                  source={{ uri }}
                  style={[styles.media, mediaStyle]}
                  resizeMode={resizeMode || "contain"}
                  fadeDuration={0}
                  onLoadStart={onMediaLoadStart}
                  onLoadEnd={() => onMediaReady?.()}
                />
              ) : (
                <ExpoImage
                  source={imageSource}
                  style={[styles.media, mediaStyle]}
                  contentFit={String(resizeMode || "contain").toLowerCase() === "cover" ? "cover" : "contain"}
                  cachePolicy="memory-disk"
                  transition={0}
                  onLoadStart={onMediaLoadStart}
                  onLoad={() => onMediaReady?.()}
                  onError={() => onMediaReady?.()}
                />
              )}
            </ColorMatrix>
          ) : useNativeImage ? (
            <RNImage
              source={{ uri }}
              style={[styles.media, mediaStyle]}
              resizeMode={resizeMode || "contain"}
              fadeDuration={0}
              onLoadStart={onMediaLoadStart}
              onLoadEnd={() => onMediaReady?.()}
            />
          ) : (
            <ExpoImage
              source={imageSource}
              style={[styles.media, mediaStyle]}
              contentFit={String(resizeMode || "contain").toLowerCase() === "cover" ? "cover" : "contain"}
              cachePolicy="memory-disk"
              transition={0}
              onLoadStart={onMediaLoadStart}
              onLoad={() => onMediaReady?.()}
              onError={() => onMediaReady?.()}
            />
          )
        )}
      </Animated.View>
    </GestureDetector>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  media: {
    width: "100%",
    height: "100%",
  },
});
