import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { constrainPlacement } from '../collage/placement';
import { constrainMedia, mediaRect, normalizeAngle, transformGesture } from './geometry';
import type { Transform } from './model';

type Props = {
  asset: { width: number; height: number };
  width: number; height: number; value: Transform; cell: boolean; selected: boolean; disabled: boolean;
  children: ReactNode;
  onSelect: () => void; onCommit: (value: Transform) => void; onBusy: (value: boolean) => void; onTap?: () => void;
};
function point(event: GestureResponderEvent) {
  const [a, b] = [...event.nativeEvent.touches].sort((x, y) => String(x.identifier).localeCompare(String(y.identifier))).slice(0, 2);
  if (!a) return null;
  return { x: b ? (a.pageX + b.pageX) / 2 : a.pageX, y: b ? (a.pageY + b.pageY) / 2 : a.pageY,
    localX: b ? (a.locationX + b.locationX) / 2 : a.locationX, localY: b ? (a.locationY + b.locationY) / 2 : a.locationY,
    distance: b ? Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY) : 0,
    angle: b ? Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) : 0, count: b ? 2 : 1 };
}
type Point = NonNullable<ReturnType<typeof point>>;
export default function TransformSurface(props: Props) {
  const [preview, setPreview] = useState<{ source: Transform; value: Transform } | null>(null);
  const input = useRef(props);
  const gesture = useRef<{ point: Point; start: Transform; latest: Transform; source: Transform; moved: boolean; multiple: boolean } | null>(null);
  useLayoutEffect(() => { input.current = props; }, [props]);
  const finish = useRef((tap: boolean) => {
    const active = gesture.current;
    if (!active) return;
    gesture.current = null;
    if (active.moved) input.current.onCommit(active.latest);
    else if (tap && !active.multiple) input.current.onTap?.();
    input.current.onBusy(false); setPreview(null);
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') finish.current(false); });
    return () => sub.remove();
  }, []);
  // PanResponder stores event handlers. Ref reads occur in those handlers only.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !input.current.disabled,
    onMoveShouldSetPanResponder: () => !input.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => {
      const sample = point(event), p = input.current;
      if (!sample || p.disabled) return;
      const initial = p.cell ? constrainPlacement(p.asset, p.width, p.height, p.value) : constrainMedia(p.value);
      gesture.current = { point: sample, start: initial, latest: initial, source: p.value, moved: false, multiple: sample.count > 1 };
      p.onSelect(); p.onBusy(true);
    },
    onPanResponderMove: event => {
      const sample = point(event), active = gesture.current, p = input.current;
      if (!sample || !active) return;
      active.multiple ||= sample.count > 1;
      if (sample.count !== active.point.count) { active.point = sample; active.start = active.latest; return; }
      const dx = sample.x - active.point.x, dy = sample.y - active.point.y;
      const ratio = sample.count === 2 && active.point.distance > 0 ? sample.distance / active.point.distance : 1;
      const angle = sample.count === 2 ? normalizeAngle(sample.angle - active.point.angle) : 0;
      if (Math.hypot(dx, dy) > 2 || Math.abs(ratio - 1) > .005 || Math.abs(angle) > .005) active.moved = true;
      if (!active.moved) return;
      const value = transformGesture(active.start, p.width, p.height, dx, dy, ratio, angle, active.point.localX, active.point.localY, p.cell ? 1 : .25, p.cell ? 4 : 6);
      active.latest = p.cell ? constrainPlacement(p.asset, p.width, p.height, value) : constrainMedia(value);
      setPreview({ source: active.source, value: active.latest });
    },
    onPanResponderRelease: () => finish.current(true),
    onPanResponderTerminate: () => finish.current(false),
  }));
  const raw = preview?.source === props.value ? preview.value : props.value;
  const value = props.cell ? constrainPlacement(props.asset, props.width, props.height, raw) : constrainMedia(raw);
  const rect = mediaRect(props.asset, props.width, props.height, value);
  return <View accessibilityLabel={props.cell ? 'Kolaj fotoğrafı. Sürükle, yakınlaştır ve döndür.' : 'Story medyası. Sürükle, yakınlaştır ve döndür.'} style={{ width: props.width, height: props.height, overflow: 'hidden' }} {...responder.panHandlers}>
    <View pointerEvents="none" style={[{ position: 'absolute' }, rect, { transform: [{ rotate: `${value.rotation}rad` }] }]}>
      {props.children}
      {props.selected && !props.cell && <View style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: '#ffffff99' }]} />}
    </View>
    {props.selected && props.cell && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderWidth: 1.5, borderColor: '#ffffffaa' }]} />}
  </View>;
}
