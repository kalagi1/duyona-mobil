/* eslint-disable react-hooks/refs -- PanResponder accesses these refs only inside gesture event callbacks. */
import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { newStoryId } from '../core/document';
export function StoryDrawingLayers({
  layers = []
}) {
  return <Svg pointerEvents="none" style={StyleSheet.absoluteFill} viewBox="0 0 1080 1920">
    {layers.filter(layer => layer.type === 'drawing').map(layer => <Polyline key={layer.id} points={layer.points.map(p => p.join(',')).join(' ')} fill="none" stroke={layer.color} strokeWidth={layer.width || 10} strokeLinecap="round" strokeLinejoin="round" />)}
  </Svg>;
}
export default function StoryDrawing({
  enabled,
  ratio,
  color,
  onCommit
}) {
  const points = useRef([]);
  const [preview, setPreview] = useState([]);
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => enabled,
    onMoveShouldSetPanResponder: () => enabled,
    onPanResponderGrant: event => {
      const {
        locationX,
        locationY
      } = event.nativeEvent;
      points.current = [[Math.round(locationX / ratio), Math.round(locationY / ratio)]];
      setPreview([...points.current]);
    },
    onPanResponderMove: event => {
      const {
        locationX,
        locationY
      } = event.nativeEvent;
      const next = [Math.round(locationX / ratio), Math.round(locationY / ratio)],
        last = points.current.at(-1);
      if (!last || Math.hypot(next[0] - last[0], next[1] - last[1]) < 14) return;
      points.current.push(next);
      setPreview([...points.current]);
    },
    onPanResponderRelease: () => {
      if (points.current.length > 1) onCommit({
        id: newStoryId(),
        type: 'drawing',
        points: points.current,
        color,
        width: 10
      });
      points.current = [];
      setPreview([]);
    },
    onPanResponderTerminate: () => {
      points.current = [];
      setPreview([]);
    }
  }), [enabled, ratio, color, onCommit]);
  return <View pointerEvents={enabled ? 'auto' : 'none'} style={StyleSheet.absoluteFill} {...responder.panHandlers}><StoryDrawingLayers layers={[{
      id: 'preview',
      type: 'drawing',
      points: preview,
      color,
      width: 10
    }]} /></View>;
}
