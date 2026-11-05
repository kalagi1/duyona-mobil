import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STORY_BRAND_COLOR } from '../config';
import { reviseComposition } from '../core/composition';
import type { Transform } from '../editor/model';
import { saveCaptureComposition, type CaptureSession } from '../storage/captures';
import { createCompositionWriter, type SaveState } from '../storage/compositionWriter';
import type { Collage, CollageCell } from './model';
import { cellImageRect, constrainPlacement, gesturePlacement } from './placement';
import { collageTemplates, makeCollage } from './templates';

function touchPoint(event: GestureResponderEvent) {
  const [a, b] = event.nativeEvent.touches;
  if (!a) return null;
  return { x: b ? (a.pageX + b.pageX) / 2 : a.pageX, y: b ? (a.pageY + b.pageY) / 2 : a.pageY,
    localX: b ? (a.locationX + b.locationX) / 2 : a.locationX, localY: b ? (a.locationY + b.locationY) / 2 : a.locationY,
    distance: b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0, count: b ? 2 : 1 };
}
function EditableCell({ cell, width, height, onCommit }: { cell: CollageCell; width: number; height: number; onCommit: (value: Transform) => void }) {
  const [transform, setTransform] = useState(cell.transform);
  const latest = useRef(cell.transform);
  const start = useRef<{ point: NonNullable<ReturnType<typeof touchPoint>>; transform: Transform } | null>(null);
  const commit = () => { if (latest.current !== cell.transform) onCommit(latest.current); };
  // These refs are accessed by native gesture callbacks, never during rendering.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => { const point = touchPoint(event); if (point) start.current = { point, transform: latest.current }; },
    onPanResponderMove: event => {
      const point = touchPoint(event);
      if (!point) return;
      if (!start.current || start.current.point.count !== point.count) { start.current = { point, transform: latest.current }; return; }
      const previous = start.current;
      const ratio = previous.point.distance > 0 && point.count === 2 ? point.distance / previous.point.distance : 1;
      const moved = gesturePlacement(previous.transform, width, height, point.x - previous.point.x, point.y - previous.point.y, ratio, previous.point.localX, previous.point.localY);
      latest.current = constrainPlacement(cell.photo, width, height, moved);
      setTransform(latest.current);
    },
    onPanResponderRelease: commit,
    onPanResponderTerminate: commit,
  }));
  return <View accessibilityLabel="Kolaj fotoğrafı. Sürükleyerek konumlandır, iki parmakla yakınlaştır." style={{ width, height, overflow: 'hidden' }} {...responder.panHandlers}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}><Image source={{ uri: cell.photo.uri }} contentFit="fill" style={[{ position: 'absolute' }, cellImageRect(cell.photo, width, height, transform)]} /></View>
  </View>;
}
export default function CollageWorkspace({ session }: { session: CaptureSession }) {
  const [composition, setComposition] = useState(session.composition);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const current = useRef(session.composition);
  const writer = useRef<ReturnType<typeof createCompositionWriter> | null>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const canvasWidth = Math.min(width, Math.max(0, height - insets.top - insets.bottom - 170) * 9 / 16);
  const canvasHeight = canvasWidth * 16 / 9;
  useEffect(() => {
    const instance = createCompositionWriter(value => saveCaptureComposition(session.id, value), setSaveState);
    writer.current = instance;
    return () => { instance.dispose(); writer.current = null; };
  }, [session.id]);
  const change = useCallback((background: Collage) => {
    const next = reviseComposition(current.current, { background, layers: current.current.layers });
    current.current = next; setComposition(next); writer.current?.write(next);
  }, []);
  if (composition.background.kind !== 'collage') return null;
  const collage = composition.background;
  const templates = collageTemplates(collage.cells.length);
  return <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
    <StatusBar hidden />
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Kolajı kapat" disabled={saveState !== 'saved'} onPress={() => router.replace('/home')} style={styles.icon}><Ionicons name="close" color={saveState === 'saved' ? 'white' : '#666'} size={28} /></Pressable>
      <Text style={styles.title}>Kolaj</Text>
      <View style={styles.icon}>{saveState === 'saving' ? <ActivityIndicator color="white" /> : <Ionicons name={saveState === 'saved' ? 'checkmark' : 'alert-circle-outline'} color={saveState === 'saved' ? '#ddd' : STORY_BRAND_COLOR} size={22} />}</View>
    </View>
    <View style={styles.canvasArea}><View testID="story-collage-canvas" style={{ width: canvasWidth, height: canvasHeight, overflow: 'hidden', backgroundColor: '#171717' }}>
      {collage.cells.map(cell => <View key={`${cell.id}-${composition.revision}-${canvasWidth}`} style={{ position: 'absolute', left: cell.frame.x * canvasWidth, top: cell.frame.y * canvasHeight }}>
        <EditableCell cell={cell} width={cell.frame.width * canvasWidth} height={cell.frame.height * canvasHeight} onCommit={transform => change({ ...collage, cells: collage.cells.map(value => value.id === cell.id ? { ...value, transform } : value) })} />
      </View>)}
    </View></View>
    <View style={styles.templates}>
      {templates.map(template => <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={`${template.label} kolaj şablonu`} accessibilityState={{ selected: collage.templateId === template.id }} onPress={() => { if (template.id !== collage.templateId) change(makeCollage(collage.cells.map(cell => cell.photo), template.id)); }} style={[styles.template, collage.templateId === template.id && styles.activeTemplate]}>
        <View style={{ width: 27, height: 46 }}>{template.frames.map((frame, i) => <View key={i} style={{ position: 'absolute', left: frame.x * 27, top: frame.y * 46, width: frame.width * 27, height: frame.height * 46, borderWidth: 1, borderColor: '#111', backgroundColor: '#eee' }} />)}</View>
      </Pressable>)}
    </View>
    <View style={styles.footer}>
      {saveState === 'error' ? <Pressable accessibilityRole="button" onPress={() => writer.current?.retry()}><Text style={styles.retry}>Kaydetmeyi yeniden dene</Text></Pressable> : <Text style={styles.note}>{saveState === 'saving' ? 'Kaydediliyor' : 'Cihazında korundu'}</Text>}
      <Pressable accessibilityRole="button" disabled={saveState !== 'saved'} onPress={() => router.replace('/story')} style={[styles.newCapture, saveState !== 'saved' && { opacity: .4 }]}><Text style={styles.bold}>Yeni çekim</Text></Pressable>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' }, header: { height: 50, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, title: { color: 'white', fontSize: 16, fontWeight: '600' }, canvasArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  templates: { height: 66, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 }, template: { width: 47, height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 2, borderColor: '#333' }, activeTemplate: { borderColor: STORY_BRAND_COLOR },
  footer: { height: 54, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, note: { color: '#aaa', fontSize: 11 }, retry: { color: '#efb19e', fontSize: 12 }, bold: { color: 'white', fontSize: 13, fontWeight: '600' }, newCapture: { backgroundColor: STORY_BRAND_COLOR, paddingHorizontal: 18, paddingVertical: 11, borderRadius: 22 },
});
