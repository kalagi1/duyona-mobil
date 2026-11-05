/* eslint-disable react-hooks/immutability -- Expo Video and Reanimated expose mutable native handles. */
import { useEffect } from 'react';
import { Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
export default function StoryTextLayer({
  layer,
  ratio,
  editable = false,
  onChange,
  onEdit,
  selected
}) {
  const x = useSharedValue(layer.x),
    y = useSharedValue(layer.y);
  const scale = useSharedValue(layer.scale || 1),
    angle = useSharedValue(layer.rotation || 0);
  const startX = useSharedValue(0),
    startY = useSharedValue(0),
    startScale = useSharedValue(1),
    startAngle = useSharedValue(0);
  useEffect(() => {
    x.value = layer.x;
    y.value = layer.y;
    scale.value = layer.scale || 1;
    angle.value = layer.rotation || 0;
  }, [layer, x, y, scale, angle]);
  const commit = () => onChange?.({
    x: x.value,
    y: y.value,
    scale: scale.value,
    rotation: angle.value
  });
  const pan = Gesture.Pan().enabled(editable).onStart(() => {
    startX.value = x.value;
    startY.value = y.value;
  }).onUpdate(e => {
    x.value = Math.max(0, Math.min(800, startX.value + e.translationX / ratio));
    y.value = Math.max(0, Math.min(1800, startY.value + e.translationY / ratio));
  }).onEnd(() => runOnJS(commit)());
  const pinch = Gesture.Pinch().enabled(editable).onStart(() => {
    startScale.value = scale.value;
  }).onUpdate(e => {
    scale.value = Math.max(0.5, Math.min(3, startScale.value * e.scale));
  }).onEnd(() => runOnJS(commit)());
  const rotate = Gesture.Rotation().enabled(editable).onStart(() => {
    startAngle.value = angle.value;
  }).onUpdate(e => {
    angle.value = startAngle.value + e.rotation;
  }).onEnd(() => runOnJS(commit)());
  const tap = Gesture.Tap().enabled(editable).onEnd(() => {
    if (onEdit) runOnJS(onEdit)();
  });
  const animated = useAnimatedStyle(() => ({
    left: x.value * ratio,
    top: y.value * ratio,
    transform: [{
      scale: scale.value
    }, {
      rotate: `${angle.value}rad`
    }]
  }));
  return <GestureDetector gesture={Gesture.Race(Gesture.Simultaneous(pan, pinch, rotate), tap)}>
    <Animated.View style={[styles.layer, animated, {
      borderColor: selected ? '#FFFFFF88' : 'transparent'
    }]}>
      <Text style={{
        color: layer.color || '#fff',
        fontSize: (layer.fontSize || 72) * ratio,
        lineHeight: (layer.fontSize || 72) * 1.3 * ratio,
        fontFamily: layer.fontFamily || undefined,
        fontWeight: layer.fontFamily ? '400' : '700',
        textAlign: layer.align || 'center',
        backgroundColor: layer.background || 'transparent',
        borderRadius: 8,
        paddingHorizontal: 24 * ratio,
        paddingVertical: 12 * ratio
      }}>{layer.text}</Text>
    </Animated.View>
  </GestureDetector>;
}
const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    maxWidth: '84%',
    borderWidth: 0,
    borderRadius: 8
  }
});
