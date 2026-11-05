import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { Image as RNImage, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import ViewShot from "react-native-view-shot";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_DURATION = 110;
const RESET_DURATION = 90;
const SNAP_TO_ONE_THRESHOLD = 1.02;
const SPRING_CFG = {
  damping: 14,
  stiffness: 320,
  mass: 0.22,
};

const clamp = (value, min, max) => {
  "worklet";
  return Math.min(Math.max(value, min), max);
};

const StoryCanvasEditor = forwardRef(function StoryCanvasEditor(
  {
    imageUri,
    onLoad,
    onError,
    onExport,
    onTransformCommit,
    backgroundColor = "#000000",
    style,
    initialScale = 1,
    initialTranslateX = 0,
    initialTranslateY = 0,
    initialRotation = 0,
    minScale = MIN_SCALE,
    maxScale = MAX_SCALE,
    doubleTapScale = 2,
  },
  ref
) {
  const shotRef = useRef(null);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  const scale = useSharedValue(minScale);
  const savedScale = useSharedValue(minScale);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const rotation = useSharedValue(0);
  const savedRotation = useSharedValue(0);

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

  const exportImage = useCallback(async () => {
    if (!shotRef.current?.capture) return "";
    const uri = await shotRef.current.capture();
    if (uri && onExport) {
      onExport(uri);
    }
    return uri || "";
  }, [onExport]);

  useImperativeHandle(
    ref,
    () => ({
      exportImage,
    }),
    [exportImage]
  );

  const clampTranslate = useCallback(
    (x, y, currentScale) => {
      "worklet";
      if (currentScale <= minScale) {
        return { x: 0, y: 0 };
      }
      const extra = 0.28;
      const maxX = (width.value * (currentScale - minScale)) / 2 + width.value * extra;
      const maxY = (height.value * (currentScale - minScale)) / 2 + height.value * extra;
      return {
        x: clamp(x, -maxX, maxX),
        y: clamp(y, -maxY, maxY),
      };
    },
    [height, minScale, width]
  );

  const animateReset = useCallback(() => {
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
  }, [emitTransformCommit, minScale, rotation, savedRotation, savedScale, savedX, savedY, scale, translateX, translateY]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .averageTouches(true)
        .onStart(() => {
          cancelAnimation(translateX);
          cancelAnimation(translateY);
          savedX.value = translateX.value;
          savedY.value = translateY.value;
        })
        .onUpdate((event) => {
          if (scale.value <= minScale + 0.02) {
            translateX.value = 0;
            translateY.value = 0;
            return;
          }
          const nextX = savedX.value + event.translationX;
          const nextY = savedY.value + event.translationY;
          const bounded = clampTranslate(nextX, nextY, scale.value);
          translateX.value = bounded.x;
          translateY.value = bounded.y;
        })
        .onEnd(() => {
          const bounded = clampTranslate(translateX.value, translateY.value, scale.value);
          translateX.value = withSpring(bounded.x, SPRING_CFG);
          translateY.value = withSpring(bounded.y, SPRING_CFG);
          savedX.value = bounded.x;
          savedY.value = bounded.y;
          runOnJS(emitTransformCommit)(scale.value, bounded.x, bounded.y, rotation.value);
        }),
    [clampTranslate, emitTransformCommit, minScale, rotation, savedX, savedY, scale, translateX, translateY]
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onBegin(() => {
          cancelAnimation(scale);
          cancelAnimation(translateX);
          cancelAnimation(translateY);
          savedScale.value = scale.value;
        })
        .onUpdate((event) => {
          const normalizedScale = savedScale.value * event.scale;
          const nextScale = clamp(normalizedScale, minScale, maxScale);
          const currentScale = Math.max(scale.value, minScale);
          const ratio = nextScale / currentScale;
          const centerX = width.value / 2;
          const centerY = height.value / 2;
          const focalX = event.focalX - centerX;
          const focalY = event.focalY - centerY;
          const nextX = translateX.value * ratio + focalX * (1 - ratio);
          const nextY = translateY.value * ratio + focalY * (1 - ratio);
          const bounded = clampTranslate(nextX, nextY, nextScale);
          scale.value = nextScale;
          translateX.value = bounded.x;
          translateY.value = bounded.y;
        })
        .onEnd(() => {
          if (scale.value <= minScale + (SNAP_TO_ONE_THRESHOLD - 1)) {
            animateReset();
            return;
          }
          const bounded = clampTranslate(translateX.value, translateY.value, scale.value);
          translateX.value = withSpring(bounded.x, SPRING_CFG);
          translateY.value = withSpring(bounded.y, SPRING_CFG);
          savedScale.value = scale.value;
          savedX.value = bounded.x;
          savedY.value = bounded.y;
          runOnJS(emitTransformCommit)(scale.value, bounded.x, bounded.y, rotation.value);
        }),
    [animateReset, clampTranslate, emitTransformCommit, maxScale, minScale, rotation, savedScale, savedX, savedY, scale, translateX, translateY, width, height]
  );

  const doubleTapGesture = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(2)
        .maxDuration(250)
        .onStart((event) => {
          const targetScale = scale.value > minScale + 0.7 ? minScale : doubleTapScale;
          const centerX = width.value / 2;
          const centerY = height.value / 2;
          const focalX = event.x - centerX;
          const focalY = event.y - centerY;
          const ratio = targetScale / Math.max(scale.value, minScale);
          const nextX = translateX.value * ratio + focalX * (1 - ratio);
          const nextY = translateY.value * ratio + focalY * (1 - ratio);
          const bounded = clampTranslate(nextX, nextY, targetScale);
          scale.value = withTiming(targetScale, { duration: DOUBLE_TAP_DURATION });
          translateX.value = withTiming(targetScale === minScale ? 0 : bounded.x, { duration: DOUBLE_TAP_DURATION });
          translateY.value = withTiming(targetScale === minScale ? 0 : bounded.y, { duration: DOUBLE_TAP_DURATION });
          if (targetScale === minScale) {
            rotation.value = withTiming(0, { duration: DOUBLE_TAP_DURATION });
          }
          savedScale.value = targetScale;
          savedX.value = targetScale === minScale ? 0 : bounded.x;
          savedY.value = targetScale === minScale ? 0 : bounded.y;
          runOnJS(emitTransformCommit)(
            targetScale,
            targetScale === minScale ? 0 : bounded.x,
            targetScale === minScale ? 0 : bounded.y,
            targetScale === minScale ? 0 : rotation.value
          );
        }),
    [clampTranslate, doubleTapScale, emitTransformCommit, minScale, rotation, savedScale, savedX, savedY, scale, translateX, translateY, width, height]
  );

  const gesture = useMemo(
    () => Gesture.Exclusive(doubleTapGesture, Gesture.Simultaneous(panGesture, pinchGesture)),
    [doubleTapGesture, panGesture, pinchGesture]
  );

  useEffect(() => {
    const nextScale = clamp(Number(initialScale || minScale) || minScale, minScale, maxScale);
    const nextTranslateX = Number(initialTranslateX || 0) || 0;
    const nextTranslateY = Number(initialTranslateY || 0) || 0;
    const nextRotation = Number(initialRotation || 0) || 0;
    scale.value = withTiming(nextScale, { duration: RESET_DURATION });
    translateX.value = withTiming(nextTranslateX, { duration: RESET_DURATION });
    translateY.value = withTiming(nextTranslateY, { duration: RESET_DURATION });
    rotation.value = withTiming(nextRotation, { duration: RESET_DURATION });
    savedScale.value = nextScale;
    savedX.value = nextTranslateX;
    savedY.value = nextTranslateY;
    savedRotation.value = nextRotation;
  }, [
    imageUri,
    initialRotation,
    initialScale,
    initialTranslateX,
    initialTranslateY,
    maxScale,
    minScale,
    rotation,
    savedRotation,
    savedScale,
    savedX,
    savedY,
    scale,
    translateX,
    translateY,
  ]);

  const imageAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotateZ: `${rotation.value}rad` },
      { scale: scale.value },
    ],
  }));

  return (
    <View
      style={[styles.root, { backgroundColor }, style]}
      onLayout={(event) => {
        width.value = event.nativeEvent.layout.width;
        height.value = event.nativeEvent.layout.height;
      }}
    >
      <ViewShot
        ref={shotRef}
        options={{ format: "jpg", quality: 0.95, result: "tmpfile" }}
        style={[styles.capture, { backgroundColor }]}
      >
        <GestureDetector gesture={gesture}>
          <Animated.View style={styles.stage}>
            {!!imageUri ? (
              <Animated.View style={[styles.mediaLayer, imageAnimatedStyle]}>
                <RNImage source={{ uri: imageUri }} style={styles.image} resizeMode="cover" onLoad={onLoad} onError={onError} />
              </Animated.View>
            ) : null}
          </Animated.View>
        </GestureDetector>
      </ViewShot>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  capture: {
    flex: 1,
    backgroundColor: "transparent",
  },
  stage: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  mediaLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  image: {
    width: "100%",
    height: "100%",
  },
});

export default StoryCanvasEditor;
