import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, PanResponder, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Defs, Mask, Path, Rect } from 'react-native-svg';
import type { Layer, Point } from './model';
import { newLayerId } from './tools';
type Stroke = Extract<Layer, { kind: 'stroke' }>;
const path = (points: readonly Point[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x * 1080} ${p.y * 1920}`).join(' ') + (points.length === 1 ? ` l.01 .01` : '');
function Ink({ stroke, color = stroke.color }: { stroke: Stroke; color?: string }) {
  return <Path d={path(stroke.points)} stroke={color} strokeWidth={stroke.width * 1080} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
}
export function Drawing({ strokes }: { strokes: readonly Stroke[] }) {
  // A later eraser masks earlier ink only; drawing after erasing remains visible.
  return <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1080 1920">
    {strokes.map((stroke, i) => stroke.tool === 'brush' && <Defs key={`mask-${stroke.id}`}><Mask id={`ink-${stroke.id}`} x="0" y="0" width="1080" height="1920" maskUnits="userSpaceOnUse"><Rect width="1080" height="1920" fill="white" />{strokes.slice(i + 1).filter(s => s.tool === 'eraser').map(eraser => <Ink key={eraser.id} stroke={eraser} color="black" />)}</Mask></Defs>)}
    {strokes.filter(s => s.tool === 'brush').map(stroke => <Path key={stroke.id} mask={`url(#ink-${stroke.id})`} d={path(stroke.points)} stroke={stroke.color} strokeWidth={stroke.width * 1080} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
  </Svg>;
}
export default function DrawingPlane(props: { strokes: readonly Stroke[]; width: number; height: number; active: boolean; tool: 'brush' | 'eraser'; color: string; thickness: number; onCommit: (stroke: Stroke) => void; onBusy: (busy: boolean) => void }) {
  const input = useRef(props), draft = useRef<Stroke | null>(null);
  const [preview, setPreview] = useState<Stroke | null>(null);
  useLayoutEffect(() => { input.current = props; }, [props]);
  const finish = useRef(() => { if (draft.current) input.current.onCommit(draft.current); draft.current = null; setPreview(null); input.current.onBusy(false); });
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') finish.current(); }); return () => sub.remove(); }, []);
  // These refs are read only by native gesture callbacks.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => {
    const sample = (event: GestureResponderEvent): Point => ({ x: Math.max(0, Math.min(1, event.nativeEvent.locationX / input.current.width)), y: Math.max(0, Math.min(1, event.nativeEvent.locationY / input.current.height)) });
    return PanResponder.create({
      onStartShouldSetPanResponder: () => input.current.active,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: event => { const p = input.current; draft.current = { id: newLayerId(), kind: 'stroke', tool: p.tool, color: p.color, width: p.thickness, points: [sample(event)] }; setPreview(draft.current); p.onBusy(true); },
      onPanResponderMove: event => {
        const stroke = draft.current; if (!stroke || stroke.points.length >= 4096) return;
        const p = sample(event), last = stroke.points[stroke.points.length - 1];
        if (Math.hypot((p.x - last.x) * input.current.width, (p.y - last.y) * input.current.height) < 1.5) return;
        draft.current = { ...stroke, points: [...stroke.points, p] }; setPreview(draft.current);
      },
      onPanResponderRelease: () => finish.current(), onPanResponderTerminate: () => finish.current(),
    });
  });
  return <View pointerEvents={props.active ? 'auto' : 'none'} style={StyleSheet.absoluteFill} {...responder.panHandlers}><Drawing strokes={preview ? [...props.strokes, preview] : props.strokes} /></View>;
}
