import React, { memo, useEffect, useMemo, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

const MIN_SCALE = 0.72;
const MAX_SCALE = 2.4;
const DELETE_CENTER_OFFSET = 34;
const DELETE_DRAG_ALLOWANCE = 0;
const DELETE_NEAR_X = 28;
const DELETE_NEAR_Y = 28;
const CENTER_GUIDE_THRESHOLD = 14;

const clamp = (value, min, max) => {
  "worklet";
  return Math.min(Math.max(value, min), max);
};

function clampCenter({
  x,
  y,
  scale,
  itemWidth,
  itemHeight,
  canvasWidth,
  canvasHeight,
  allowOverflowBottom = 0,
}) {
  "worklet";
  const halfWidth = ((itemWidth || 0) * scale) / 2;
  const halfHeight = ((itemHeight || 0) * scale) / 2;
  return {
    x: clamp(x, halfWidth, Math.max(halfWidth, canvasWidth - halfWidth)),
    y: clamp(
      y,
      halfHeight,
      Math.max(halfHeight, canvasHeight + allowOverflowBottom - halfHeight)
    ),
  };
}

function TransformOverlayShell({
  overlay,
  canvasSize,
  overlayFrame,
  selected = false,
  onSelect,
  onChange,
  onDelete,
  onDragStateChange,
  onDoubleTap,
  onTap,
  children,
}) {
  const [itemSize, setItemSize] = useState({
    width: Math.max(0, Number(overlay?.width || 0) || 0),
    height: Math.max(0, Number(overlay?.height || 0) || 0),
  });
  const [draggingState, setDraggingState] = useState(false);
  const frameX = Number(overlayFrame?.x || overlayFrame?.offsetX || 0) || 0;
  const frameY = Number(overlayFrame?.y || overlayFrame?.offsetY || 0) || 0;
  const frameWidth = Math.max(
    1,
    Number(overlayFrame?.width || canvasSize?.width || 0)
  );
  const frameHeight = Math.max(
    1,
    Number(overlayFrame?.height || canvasSize?.height || 0)
  );
  const canvasWidth = Math.max(1, Number(canvasSize?.width || frameWidth));
  const canvasHeight = Math.max(1, Number(canvasSize?.height || frameHeight));

  const translateX = useSharedValue(
    frameX + (overlay?.position?.x ?? 0.5) * frameWidth
  );
  const translateY = useSharedValue(
    frameY + (overlay?.position?.y ?? 0.3) * frameHeight
  );
  const scale = useSharedValue(Number(overlay?.scale || 1) || 1);
  const rotation = useSharedValue(Number(overlay?.rotation || 0) || 0);
  const startX = useSharedValue(translateX.value);
  const startY = useSharedValue(translateY.value);
  const startScale = useSharedValue(scale.value);
  const startRotation = useSharedValue(rotation.value);
  const isDragging = useSharedValue(0);
  const itemWidthSV = useSharedValue(itemSize.width);
  const itemHeightSV = useSharedValue(itemSize.height);

  useEffect(() => {
    translateX.value = frameX + (overlay?.position?.x ?? 0.5) * frameWidth;
    translateY.value = frameY + (overlay?.position?.y ?? 0.3) * frameHeight;
    scale.value = Number(overlay?.scale || 1) || 1;
    rotation.value = Number(overlay?.rotation || 0) || 0;
  }, [
    frameHeight,
    frameWidth,
    frameX,
    frameY,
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
    itemWidthSV.value = itemSize.width;
    itemHeightSV.value = itemSize.height;
  }, [itemHeightSV, itemSize.height, itemSize.width, itemWidthSV]);

  const commitOverlay = useMemo(
    () => (nextX, nextY, nextScale, nextRotation) => {
      if (!overlay?.id || !onChange) return;
      onChange(overlay.id, {
        position: {
          x: clamp((nextX - frameX) / frameWidth, 0, 1),
          y: clamp((nextY - frameY) / frameHeight, 0, 1),
        },
        scale: clamp(nextScale, MIN_SCALE, MAX_SCALE),
        rotation: nextRotation,
      });
    },
    [frameHeight, frameWidth, frameX, frameY, onChange, overlay?.id]
  );

  const panGesture = Gesture.Pan()
    .onBegin(() => {
      startX.value = translateX.value;
      startY.value = translateY.value;
      isDragging.value = 1;
      runOnJS(setDraggingState)(true);
      if (onSelect && overlay?.id) runOnJS(onSelect)(overlay.id);
      if (onDragStateChange && overlay?.id) {
        runOnJS(onDragStateChange)({ dragging: true, overlayId: overlay.id, nearDelete: false });
      }
    })
    .onUpdate((event) => {
      const next = clampCenter({
        x: startX.value + event.translationX,
        y: startY.value + event.translationY,
        scale: scale.value,
        itemWidth: itemWidthSV.value,
        itemHeight: itemHeightSV.value,
        canvasWidth: frameWidth,
        canvasHeight: frameHeight,
        allowOverflowBottom: DELETE_DRAG_ALLOWANCE,
      });
      translateX.value = frameX + next.x;
      translateY.value = frameY + next.y;
      if (onDragStateChange && overlay?.id) {
        const deleteCenterX = canvasWidth / 2;
        const deleteCenterY = canvasHeight - DELETE_CENTER_OFFSET;
        const nearDelete =
          Math.abs(translateX.value - deleteCenterX) < DELETE_NEAR_X &&
          Math.abs(translateY.value - deleteCenterY) < DELETE_NEAR_Y;
        runOnJS(onDragStateChange)({
          dragging: true,
          overlayId: overlay.id,
          nearDelete,
          centerX: translateX.value,
          centerY: translateY.value,
          alignedX:
            Math.abs(translateX.value - (frameX + frameWidth / 2)) <
            CENTER_GUIDE_THRESHOLD,
          alignedY:
            Math.abs(translateY.value - (frameY + frameHeight / 2)) <
            CENTER_GUIDE_THRESHOLD,
        });
      }
    })
    .onFinalize(() => {
      isDragging.value = 0;
      runOnJS(setDraggingState)(false);
      const deleteCenterX = canvasWidth / 2;
      const deleteCenterY = canvasHeight - DELETE_CENTER_OFFSET;
      const shouldDelete =
        Math.abs(translateX.value - deleteCenterX) < DELETE_NEAR_X &&
        Math.abs(translateY.value - deleteCenterY) < DELETE_NEAR_Y;
      if (onDragStateChange && overlay?.id) {
        runOnJS(onDragStateChange)({
          dragging: false,
          overlayId: overlay.id,
          nearDelete: false,
          centerX: null,
          centerY: null,
          alignedX: false,
          alignedY: false,
        });
      }
      if (shouldDelete && onDelete && overlay?.id) {
        runOnJS(onDelete)(overlay.id);
        return;
      }
      runOnJS(commitOverlay)(translateX.value, translateY.value, scale.value, rotation.value);
    });

  const pinchGesture = Gesture.Pinch()
    .onBegin(() => {
      startScale.value = scale.value;
      if (onSelect && overlay?.id) runOnJS(onSelect)(overlay.id);
    })
    .onUpdate((event) => {
      const nextScale = clamp(startScale.value * event.scale, MIN_SCALE, MAX_SCALE);
      scale.value = nextScale;
      const next = clampCenter({
        x: translateX.value - frameX,
        y: translateY.value - frameY,
        scale: nextScale,
        itemWidth: itemWidthSV.value,
        itemHeight: itemHeightSV.value,
        canvasWidth: frameWidth,
        canvasHeight: frameHeight,
      });
      translateX.value = frameX + next.x;
      translateY.value = frameY + next.y;
    })
    .onFinalize(() => {
      runOnJS(commitOverlay)(translateX.value, translateY.value, scale.value, rotation.value);
    });

  const rotationGesture = Gesture.Rotation()
    .onBegin(() => {
      startRotation.value = rotation.value;
      if (onSelect && overlay?.id) runOnJS(onSelect)(overlay.id);
    })
    .onUpdate((event) => {
      rotation.value = startRotation.value + event.rotation;
    })
    .onFinalize(() => {
      runOnJS(commitOverlay)(translateX.value, translateY.value, scale.value, rotation.value);
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (onDoubleTap && overlay?.id) runOnJS(onDoubleTap)(overlay.id);
    });

  const tapGesture = Gesture.Tap()
    .requireExternalGestureToFail(doubleTapGesture)
    .onEnd(() => {
      if (onSelect && overlay?.id) runOnJS(onSelect)(overlay.id);
      if (onTap && overlay?.id) runOnJS(onTap)(overlay.id);
    });

  const gesture = Gesture.Simultaneous(
    doubleTapGesture,
    tapGesture,
    panGesture,
    pinchGesture,
    rotationGesture
  );

  const animatedStyle = useAnimatedStyle(() => ({
    position: "absolute",
    left: 0,
    top: 0,
    transform: [
      { translateX: translateX.value - itemWidthSV.value / 2 },
      { translateY: translateY.value - itemHeightSV.value / 2 },
      { scale: scale.value * (isDragging.value ? 1.03 : 1) },
      { rotateZ: `${rotation.value}rad` },
    ],
    opacity:
      itemWidthSV.value > 0 && itemHeightSV.value > 0
        ? isDragging.value
          ? 0.84
          : 1
        : 0,
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={animatedStyle}>
        {children({
          selected,
          dragging: draggingState,
          onLayout: (event) => {
            const { width, height } = event.nativeEvent.layout || {};
            if (!width || !height) return;
            const nextWidth = Math.round(width);
            const nextHeight = Math.round(height);
            setItemSize((prev) =>
              prev.width === nextWidth && prev.height === nextHeight
                ? prev
                : { width: nextWidth, height: nextHeight }
            );
            if (
              overlay?.id &&
              onChange &&
              (Math.abs(Number(overlay?.width || 0) - nextWidth) > 1 ||
                Math.abs(Number(overlay?.height || 0) - nextHeight) > 1)
            ) {
              onChange(overlay.id, {
                width: nextWidth,
                height: nextHeight,
              });
            }
          },
        })}
      </Animated.View>
    </GestureDetector>
  );
}

export default memo(TransformOverlayShell);
