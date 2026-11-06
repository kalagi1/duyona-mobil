import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, PanResponder, Text, View, type GestureResponderEvent } from 'react-native';
import { fontStyle } from './fonts';
import ObjectFrame from './ObjectFrame';
import { layerTransform, cycleStickerAppearance, isSemanticSticker, stickerLook, type ObjectLayer } from './tools';
import type { Transform } from './model';
function sample(event: GestureResponderEvent) {
  const [a, b] = [...event.nativeEvent.touches].sort((x, y) => String(x.identifier).localeCompare(String(y.identifier)));
  if (!a) return null;
  return { x: b ? (a.pageX + b.pageX) / 2 : a.pageX, y: b ? (a.pageY + b.pageY) / 2 : a.pageY, count: b ? 2 : 1,
    distance: b ? Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY) : 0, angle: b ? Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) : 0 };
}
export function ObjectContent({ layer, width, height, onError }: { layer: ObjectLayer; width: number; height: number; onError?: () => void }) {
  if (layer.kind === 'text') return <Text style={[fontStyle(layer.fontId), { color: layer.color, fontSize: layer.fontSize * width, textAlign: layer.alignment, backgroundColor: layer.background || 'transparent', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6, overflow: 'hidden' }]}>{layer.text}</Text>;
  const c = layer.content;
  if (c.kind === 'gif') return <Image source={{ uri: c.localUri }} autoplay contentFit="contain" style={{ width: layer.width * width, height: layer.height * height }} onError={onError} />;
  if (c.kind === 'emoji') return <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: layer.height * height * .83, textAlign: 'center' }}>{c.value}</Text>;
  const look = stickerLook(layer.appearance), icon = c.kind === 'mention' ? '' : c.kind === 'location' ? '⌖ ' : '↗ ';
  const label = c.kind === 'mention' ? `@${c.label.replace(/^@+/,'')}` : c.label;
  return <View style={{ width: layer.width*width, height: layer.height*height, borderRadius: look.radius*width, backgroundColor: look.background, paddingHorizontal: look.paddingX*width, paddingVertical: look.paddingY*width, justifyContent: 'center' }}><Text numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.7} style={{ color: look.color, fontSize: width*look.fontSize, fontWeight: '800', textAlign: 'center', lineHeight: width*look.fontSize*1.2, ...(look.shadow ? { textShadowColor: '#0009', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } : {}) }}>{icon}{label}</Text></View>;
}
export default function SceneObject(props: { layer: ObjectLayer; width: number; height: number; canvasTop: number; disabled: boolean; selected: boolean; onSelect: () => void; onEdit: () => void; onCommit: (layer: ObjectLayer) => void; onDelete: () => void; onDrag: (active: boolean, deleting: boolean) => void; onError: () => void }) {
  const input = useRef(props);
  const gesture = useRef<{ point: NonNullable<ReturnType<typeof sample>>; start: Transform; value: Transform; moved: boolean; deleting: boolean; multiple: boolean; edited: boolean } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearLongPress = () => { if (longPress.current) clearTimeout(longPress.current); longPress.current = null; };
  useEffect(() => () => { if (longPress.current) clearTimeout(longPress.current); }, []);
  const [preview, setPreview] = useState<Transform | null>(null);
  useLayoutEffect(() => { input.current = props; }, [props]);
  const finish = useRef((released: boolean) => {
    clearLongPress();
    const g = gesture.current, p = input.current; if (!g) return;
    gesture.current = null;
    if (g.moved) { if (released && g.deleting) p.onDelete(); else p.onCommit({ ...p.layer, transform: layerTransform(g.value) }); }
    else if (released && !g.multiple && !g.edited) { if (isSemanticSticker(p.layer)) p.onCommit(cycleStickerAppearance(p.layer)); else p.onEdit(); }
    setPreview(null); p.onDrag(false, false);
  });
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') finish.current(false); }); return () => sub.remove(); }, []);
  // Refs are read by the stored event callbacks, never during render.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !input.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => { const point = sample(event), p = input.current; if (!point) return; gesture.current = { point, start: p.layer.transform, value: p.layer.transform, moved: false, deleting: false, multiple: point.count === 2, edited: false }; p.onSelect();
      if (isSemanticSticker(p.layer)) longPress.current = setTimeout(() => { const g = gesture.current; if (g && !g.moved && !g.multiple) { g.edited = true; input.current.onEdit(); } }, 450);
    },
    onPanResponderMove: event => {
      const point = sample(event), g = gesture.current, p = input.current; if (!point || !g) return;
      g.multiple ||= point.count === 2;
      if (point.count === 2) clearLongPress();
      if (point.count !== g.point.count) { g.start = g.value; g.point = point; return; }
      const dx = point.x - g.point.x, dy = point.y - g.point.y;
      const ratio = point.count === 2 && g.point.distance > 0 ? point.distance / g.point.distance : 1;
      const angle = point.count === 2 ? point.angle - g.point.angle : 0;
      g.moved ||= Math.hypot(dx, dy) > 3 || Math.abs(ratio - 1) > .01 || Math.abs(angle) > .01;
      if (!g.moved) return;
      clearLongPress();
      g.value = layerTransform({ x: g.start.x + dx / p.width, y: g.start.y + dy / p.height, scale: g.start.scale * ratio, rotation: g.start.rotation + angle });
      g.deleting = point.count === 1 && point.y > p.canvasTop + p.height - 74;
      setPreview(g.value); p.onDrag(true, g.deleting);
    },
    onPanResponderRelease: () => finish.current(true), onPanResponderTerminate: () => finish.current(false),
  }));
  const t = preview || props.layer.transform, objectWidth = props.layer.width * props.width;
  return <ObjectFrame transform={t} objectWidth={objectWidth} width={props.width} height={props.height} accessibilityLabel={props.layer.kind === 'text' ? props.layer.text : 'Story sticker'} accessibilityHint={isSemanticSticker(props.layer) ? 'Görünümü değiştirmek için dokun. İçeriği düzenlemek için uzun bas. Taşımak için sürükle; iki parmakla büyüt ve döndür.' : 'Düzenlemek için dokun. Taşımak için sürükle. İki parmakla büyüt ve döndür.'} accessibilityActions={[{ name: 'activate', label: isSemanticSticker(props.layer) ? 'Görünümü değiştir' : 'Düzenle' }, { name: 'edit', label: 'İçeriği düzenle' }, { name: 'delete', label: 'Sil' }]} onAccessibilityAction={event => { if (!props.disabled) { if (event.nativeEvent.actionName === 'delete') props.onDelete(); else if (event.nativeEvent.actionName === 'activate' && isSemanticSticker(props.layer)) props.onCommit(cycleStickerAppearance(props.layer)); else props.onEdit(); } }} {...responder.panHandlers} style={{ opacity: preview && t.y > .9 ? .65 : 1 }}>
    <View pointerEvents="none"><ObjectContent layer={props.layer} width={props.width} height={props.height} onError={props.onError} /></View>
  </ObjectFrame>;
}
