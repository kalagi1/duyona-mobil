import { useCallback, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions } from 'react-native';
import { PanGestureHandler, PinchGestureHandler, State } from 'react-native-gesture-handler';

export default function ZoomablePostImage({ uri, active, onZoomStateChange, onLoad, onError, width, height, zoom = 1, resizeMode = "contain" }) {
  const window = useWindowDimensions();
  const w = width || window.width, h = height || window.height;
  const [base] = useState(() => new Animated.Value(1));
  const [pinch] = useState(() => new Animated.Value(1));
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));
  const [zoomed, setZoomed] = useState(false);
  const scaleRef = useRef(1);
  const panOffset = useRef({ x: 0, y: 0 });
  const pinchRef = useRef(null), panRef = useRef(null);
  const scale = Animated.multiply(Animated.multiply(base, pinch), active ? zoom : 1);
  const onPinch = useMemo(() => Animated.event([{ nativeEvent: { scale: pinch } }], { useNativeDriver: true }), [pinch]);
  const onPinchState = useCallback(({ nativeEvent: event }) => {
    if (event.state === State.BEGAN || event.state === State.ACTIVE) onZoomStateChange?.(true);
    if (event.oldState === State.ACTIVE) {
      const next = Math.max(1 / zoom, Math.min(4 / zoom, scaleRef.current * (event.scale || 1)));
      scaleRef.current = next; base.setValue(next); pinch.setValue(1);
      setZoomed(next * zoom > 1.02); onZoomStateChange?.(next * zoom > 1.02);
      if (next * zoom <= 1.02) { x.setValue(0); y.setValue(0); panOffset.current = { x: 0, y: 0 }; }
    } else if ([State.CANCELLED, State.FAILED, State.END].includes(event.state)) onZoomStateChange?.(scaleRef.current * zoom > 1.02);
  }, [base, pinch, onZoomStateChange, zoom, x, y]);
  const pan = ({ nativeEvent: event }) => {
    const ratio = scaleRef.current * zoom;
    const nextX = Math.max(-w * (ratio - 1) / 2, Math.min(w * (ratio - 1) / 2, panOffset.current.x + (event.translationX || 0)));
    const nextY = Math.max(-h * (ratio - 1) / 2, Math.min(h * (ratio - 1) / 2, panOffset.current.y + (event.translationY || 0)));
    x.setValue(nextX); y.setValue(nextY);
    if (event.oldState === State.ACTIVE) panOffset.current = { x: nextX, y: nextY };
  };
  return <PinchGestureHandler ref={pinchRef} simultaneousHandlers={panRef} onGestureEvent={onPinch} onHandlerStateChange={onPinchState}>
    <Animated.View style={{ width: w, height: h, overflow: 'hidden' }}>
      <PanGestureHandler ref={panRef} simultaneousHandlers={pinchRef} enabled={zoomed || zoom > 1} maxPointers={1} onGestureEvent={pan} onHandlerStateChange={pan}>
        <Animated.View style={StyleSheet.absoluteFill}>
          <Animated.Image source={{ uri }} onLoad={onLoad} onError={onError} accessibilityLabel="Gönderi görseli"
            style={[StyleSheet.absoluteFill, { width: w, height: h, transform: [{ translateX: x }, { translateY: y }, { scale }] }]} resizeMode={resizeMode} />
        </Animated.View>
      </PanGestureHandler>
    </Animated.View>
  </PinchGestureHandler>;
}
