import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { clampZoom, containedMediaSize, MAX_MEDIA_ZOOM, zoomOffset } from '../../src/lib/mediaZoom';

export default function ZoomableMedia({ children, width, height, mediaWidth, mediaHeight, enabled = true,
  onZoomChange, onTap, onHoldChange, resetToken, reducedMotion }) {
  const scale = useSharedValue(1), x = useSharedValue(0), y = useSharedValue(0);
  const startScale = useSharedValue(1), startX = useSharedValue(0), startY = useSharedValue(0);
  const focalX = useSharedValue(0), focalY = useSharedValue(0);
  const pinching = useSharedValue(false);
  const panX = useSharedValue(0), panY = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);
  const reportZoom = useCallback(value => { setZoomed(value); onZoomChange?.(value); }, [onZoomChange]);
  const hold = useCallback(value => onHoldChange?.(value), [onHoldChange]);
  const tap = useCallback(() => onTap?.(), [onTap]);
  const content = containedMediaSize(width, height, mediaWidth, mediaHeight);
  const contentWidth = content.width, contentHeight = content.height;
  const duration = reducedMotion ? 0 : 220;
  useEffect(() => {
    scale.set(withTiming(1, { duration }));
    x.set(withTiming(0, { duration }));
    y.set(withTiming(0, { duration }));
    // Report from the JS queue so reset also releases the parent pager.
    const task = setTimeout(() => reportZoom(false), 0);
    return () => clearTimeout(task);
  }, [resetToken, enabled, width, height, scale, x, y, duration, reportZoom]);
  useEffect(() => () => { onZoomChange?.(false); onHoldChange?.(false); }, [onZoomChange, onHoldChange]);

  const pinch = Gesture.Pinch().enabled(enabled)
    .onStart(event => {
      pinching.set(true);
      startScale.set(scale.value); startX.set(x.value); startY.set(y.value);
      focalX.set(event.focalX - width / 2); focalY.set(event.focalY - height / 2);
      runOnJS(reportZoom)(true);
    })
    .onUpdate(event => {
      const next = clampZoom(startScale.value * event.scale, 1, MAX_MEDIA_ZOOM);
      const ratio = next / startScale.value;
      x.set(zoomOffset(event.focalX - width / 2 - (focalX.value - startX.value) * ratio, next, width, contentWidth));
      y.set(zoomOffset(event.focalY - height / 2 - (focalY.value - startY.value) * ratio, next, height, contentHeight));
      scale.set(next);
    })
    .onFinalize(() => {
      if (!pinching.value) return;
      pinching.set(false);
      const remainsZoomed = scale.value >= 1.03;
      if (!remainsZoomed) {
        scale.set(withTiming(1, { duration })); x.set(withTiming(0, { duration })); y.set(withTiming(0, { duration }));
      }
      runOnJS(reportZoom)(remainsZoomed);
    });
  const pan = Gesture.Pan().enabled(enabled && zoomed).maxPointers(1)
    .onStart(() => { panX.set(x.value); panY.set(y.value); })
    .onUpdate(event => {
      x.set(zoomOffset(panX.value + event.translationX, scale.value, width, contentWidth));
      y.set(zoomOffset(panY.value + event.translationY, scale.value, height, contentHeight));
    });
  const doubleTap = Gesture.Tap().enabled(enabled).numberOfTaps(2).maxDelay(250)
    .onEnd((event, success) => {
      if (!success) return;
      const next = scale.value > 1.03 ? 1 : 3;
      x.set(withTiming(zoomOffset((width / 2 - event.x) * (next - 1), next, width, contentWidth), { duration }));
      y.set(withTiming(zoomOffset((height / 2 - event.y) * (next - 1), next, height, contentHeight), { duration }));
      scale.set(withTiming(next, { duration }));
      runOnJS(reportZoom)(next > 1);
    });
  const singleTap = Gesture.Tap().enabled(enabled).onEnd((_, success) => { if (success) runOnJS(tap)(); });
  const longPress = Gesture.LongPress().enabled(enabled).minDuration(300)
    .onStart(() => runOnJS(hold)(true)).onFinalize(() => runOnJS(hold)(false));
  const gesture = Gesture.Simultaneous(pinch, pan, Gesture.Race(longPress, Gesture.Exclusive(doubleTap, singleTap)));
  const transform = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));
  return <GestureDetector gesture={gesture}>
    <View collapsable={false} style={styles.viewport}>
      <Animated.View style={[styles.fill, transform]}>{children}</Animated.View>
    </View>
  </GestureDetector>;
}
const styles = StyleSheet.create({
  viewport: { flex: 1, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
});
