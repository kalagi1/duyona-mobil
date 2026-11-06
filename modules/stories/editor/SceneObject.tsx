import PhotoCard from '../collage/creative/PhotoCard';
import { storyHaptic } from '../feedback/haptics';
import { cyclePhotoCorners, isPhoto } from '../collage/creative/model';
import { Image } from 'expo-image';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppState, PanResponder, Text, View, type GestureResponderEvent } from 'react-native';
import { fontStyle } from './fonts';
import ObjectFrame from './ObjectFrame';
import { layerTransform, cycleStickerAppearance, isSemanticSticker, stickerLook, type ObjectLayer } from './tools';
import type { Transform, TextMention } from './model';
import WidgetCard from '../stickers/WidgetCard';
import { isWidget } from '../stickers/widgets';
import { mentionSegments } from './mentions';
import { doubleTap, NO_GUIDES, overTrash, snapObject, type CenterGuides } from './objectGesture';
import StoryIcon from '../ui/StoryIcon';
const canRestyle = (layer: ObjectLayer) => isPhoto(layer) || isSemanticSticker(layer);
function restyle(layer: ObjectLayer): ObjectLayer {
  if (layer.kind !== 'sticker') return layer;
  if (isPhoto(layer)) return cyclePhotoCorners(layer);
  return isSemanticSticker(layer) ? cycleStickerAppearance(layer) : layer;
}

function sample(event: GestureResponderEvent) {
  const [a, b] = [...event.nativeEvent.touches].sort((x, y) => String(x.identifier).localeCompare(String(y.identifier)));
  if (!a) return null;
  return { x: b ? (a.pageX + b.pageX) / 2 : a.pageX, y: b ? (a.pageY + b.pageY) / 2 : a.pageY, count: b ? 2 : 1,
    distance: b ? Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY) : 0, angle: b ? Math.atan2(b.pageY - a.pageY, b.pageX - a.pageX) : 0 };
}
export function ObjectContent({ layer, width, height, onError, onLoad, onMention, onHold, invisible = false }: { layer: ObjectLayer; width: number; height: number; onError?: () => void; onLoad?: () => void; onMention?: (mention: TextMention) => void; onHold?: (held: boolean) => void; invisible?: boolean }) {
  if (layer.kind === 'text') return <Text allowFontScaling={false} style={[fontStyle(layer.fontId), { opacity: invisible ? 0 : 1, color: layer.color, fontSize: layer.fontSize * width, textAlign: layer.alignment, paddingHorizontal: width * 8 / 390, paddingVertical: width * 5 / 390, borderRadius: 6, overflow: 'hidden' }]}><Text style={{ backgroundColor: layer.background || 'transparent' }}>{mentionSegments(layer.text, layer.mentions).map((segment, index) => segment.mention ? <Text key={index} allowFontScaling={false} style={{ textDecorationLine: 'underline' }} accessibilityRole={onMention ? 'link' : undefined} accessibilityLabel={onMention ? `${segment.text} profilini aç` : undefined} onPress={onMention ? () => onMention(segment.mention!) : undefined} onPressIn={onHold ? () => onHold(true) : undefined} onPressOut={onHold ? () => onHold(false) : undefined} onLongPress={onHold ? () => onHold(true) : undefined}>{segment.text}</Text> : segment.text)}</Text></Text>;
  const c = layer.content;
  if (c.kind === 'photo') return <PhotoCard content={c} width={layer.width*width} height={layer.height*height} onLoad={onLoad} onError={onError}/>;
  if(isWidget(c))return <WidgetCard content={c} width={layer.width*width} height={layer.height*height}/>;
  if (c.kind === 'gif') return <Image source={{ uri: c.localUri }} autoplay contentFit="contain" style={{ width: layer.width * width, height: layer.height * height }} onError={onError} />;
  if (c.kind === 'emoji') return <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: layer.height * height * .83, textAlign: 'center' }}>{c.value}</Text>;
  if (c.kind === 'chain') return <View style={{width:layer.width*width,height:layer.height*height,backgroundColor:'#E2ECE4',borderRadius:width*.045,paddingHorizontal:width*.035,paddingVertical:width*.025,flexDirection:'row',gap:width*.025,alignItems:'center'}}>
    <View style={{flex:1,gap:width*.012}}><Text allowFontScaling={false} numberOfLines={1} style={{color:'#45634E',fontSize:width*.022,fontWeight:'700',letterSpacing:width*.003}}>SEN DE EKLE</Text><Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.7} style={{color:'#203D2E',fontSize:width*.043,fontWeight:'700',lineHeight:width*.051}}>{c.label==='Sen de Ekle'?'Bu hikâyeye sen de katıl':c.label}</Text></View>
    <View style={{width:width*.09,height:width*.09,borderRadius:width*.045,backgroundColor:'#203D2E',alignItems:'center',justifyContent:'center'}}><StoryIcon name="add" size={width*.05} color="#E2ECE4"/></View>
  </View>;
  if (c.kind === 'music') {
    const look = stickerLook(layer.appearance);
    return <View style={{ width: layer.width * width, height: layer.height * height, borderRadius: 12, backgroundColor: look.background, paddingHorizontal: width * .035, justifyContent: 'center', gap: 3 }}><Text numberOfLines={1} style={{ color: look.color, fontSize: width * .04, fontWeight: '700' }}>♫ {c.label}</Text><Text numberOfLines={1} style={{ color: look.color, fontSize: width * .03 }}>{c.artist || 'Cihazdan eklenen ses'}</Text></View>;
  }
  const look = stickerLook(layer.appearance), icon = c.kind === 'mention' ? null : c.kind === 'location' ? 'location-outline' : 'link-outline';
  const label = c.kind === 'mention' ? `@${c.label.replace(/^@+/,'')}` : c.label;
  return <View style={{ width: layer.width*width, height: layer.height*height, borderRadius: look.radius*width, backgroundColor: look.background, paddingHorizontal: look.paddingX*width, paddingVertical: look.paddingY*width, justifyContent: 'center', flexDirection:'row',alignItems:'center',gap:width*look.fontSize*.3 }}>
    {icon&&<StoryIcon name={icon} size={width*look.fontSize*1.05} color={look.color}/>}
    <Text allowFontScaling={false} numberOfLines={c.kind === 'mention' ? 1 : 2} adjustsFontSizeToFit minimumFontScale={.5} style={{ flexShrink:1,color: look.color, fontSize: width*look.fontSize, fontWeight: '700', letterSpacing:-width*.0004,textAlign: 'center', lineHeight: width*look.fontSize*1.2, ...(look.shadow ? { textShadowColor: '#0009', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 } : {}) }}>{label}</Text>
  </View>;
}
export default function SceneObject(props: { layer: ObjectLayer; width: number; height: number; canvasTop: number; canvasLeft?: number; disabled: boolean; selected: boolean; animationFrame?: { opacity: number; offsetY: number }; onSelect: () => void; onEdit: () => void; onCommit: (layer: ObjectLayer) => void; onDelete: () => void; onDrag: (active: boolean, deleting: boolean, showTrash: boolean) => void; onGuides?: (guides: CenterGuides) => void; onError: () => void }) {
  const input = useRef(props);
  const gesture = useRef<{ point: NonNullable<ReturnType<typeof sample>>; start: Transform; value: Transform; moved: boolean; deleting: boolean; multiple: boolean; edited: boolean; double: boolean; guides: CenterGuides; reported: string } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const singleTap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const clearLongPress = () => { if (longPress.current) clearTimeout(longPress.current); longPress.current = null; };
  const clearTap = () => { if (singleTap.current) clearTimeout(singleTap.current); singleTap.current = null; lastTap.current = null; };
  useEffect(() => () => { if (longPress.current) clearTimeout(longPress.current); if (singleTap.current) clearTimeout(singleTap.current); }, []);
  const [preview, setPreview] = useState<Transform | null>(null);
  useLayoutEffect(() => { input.current = props; }, [props]);
  const finish = useRef((released: boolean) => {
    clearLongPress();
    const g = gesture.current, p = input.current;
    if (!released) clearTap();
    if (!g) return;
    gesture.current = null;
    if (g.moved) {
      clearTap();
      if (released && g.deleting) p.onDelete(); else p.onCommit({ ...p.layer, transform: layerTransform(g.value) });
    } else if (released && !g.multiple && !g.edited) {
      if (isPhoto(p.layer)) { clearTap(); if (!p.layer.content.cutout) { storyHaptic(); p.onCommit(restyle(p.layer)); } }
      else if (g.double) { clearTap(); storyHaptic(); p.onEdit(); }
      else {
        lastTap.current = { time: Date.now(), x: g.point.x, y: g.point.y };
        // Defer tap-to-restyle to allow a second tap to
        // edit without inserting an unwanted style change into history.
        if (canRestyle(p.layer)) singleTap.current = setTimeout(() => {
          singleTap.current = null; lastTap.current = null;
          const current = input.current;
          if (!current.disabled && canRestyle(current.layer)) current.onCommit(restyle(current.layer));
        }, 280);
      }
    } else clearTap();
    setPreview(null); p.onDrag(false, false, false); p.onGuides?.(NO_GUIDES);
  });
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state !== 'active') finish.current(false); }); return () => sub.remove(); }, []);
  // Stored callbacks read current props only when a native gesture fires.
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !input.current.disabled,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: event => {
      const point = sample(event), p = input.current; if (!point || p.disabled) return;
      const second = point.count===1 && doubleTap(lastTap.current,{time:Date.now(),x:point.x,y:point.y});
      clearTap();
      gesture.current = { point, start: p.layer.transform, value: p.layer.transform, moved: false, deleting: false, multiple: point.count===2, edited: false, double: second, guides: NO_GUIDES, reported: '' };
      p.onSelect();
      if (canRestyle(p.layer) && point.count===1) longPress.current = setTimeout(() => {
        const g = gesture.current;
        if (g && !g.moved && !g.multiple) { g.edited = true; clearTap(); if (!isPhoto(input.current.layer)) { storyHaptic(); input.current.onEdit(); } }
      },450);
    },
    onPanResponderStart: event => {
      if (gesture.current && event.nativeEvent.touches.length > 1) {
        gesture.current.multiple = true;
        clearLongPress();
      }
    },
    onPanResponderMove: event => {
      const point = sample(event), g = gesture.current, p = input.current; if (!point || !g || g.edited) return;
      g.multiple ||= point.count===2;
      if (point.count===2) clearLongPress();
      if (point.count!==g.point.count) { g.start=g.value; g.point=point; return; }
      const dx=point.x-g.point.x, dy=point.y-g.point.y;
      const ratio=point.count===2 && g.point.distance>0 ? point.distance/g.point.distance : 1;
      const angle=point.count===2 ? point.angle-g.point.angle : 0;
      g.moved ||= Math.hypot(dx,dy)>4 || Math.abs(ratio-1)>.01 || Math.abs(angle)>.01;
      if (!g.moved) return;
      clearLongPress(); clearTap();
      const raw=layerTransform({x:g.start.x+dx/p.width,y:g.start.y+dy/p.height,scale:g.start.scale*ratio,rotation:g.start.rotation+angle});
      const snapped=snapObject(raw,g.guides,p.width,p.height);
      if (snapped.guides.x && !g.guides.x || snapped.guides.y && !g.guides.y) storyHaptic();
      g.value=snapped.value; g.guides=snapped.guides;
      const showTrash=point.count===1 && !g.multiple && (dy>10 || raw.y>.68);
      const deleting=showTrash && overTrash(point.x,point.y,p.canvasLeft||0,p.canvasTop,p.width,p.height);
      if (deleting && !g.deleting) storyHaptic('impact');
      g.deleting=deleting;
      const status=`${g.deleting}/${showTrash}/${g.guides.x}/${g.guides.y}`;
      if(g.reported!==status){g.reported=status;p.onDrag(true,g.deleting,showTrash);p.onGuides?.(g.guides);}
      setPreview(g.value);
    },
    onPanResponderRelease: () => finish.current(true), onPanResponderTerminate: () => finish.current(false),
  }));
  const t = preview || props.layer.transform, objectWidth = props.layer.width * props.width;
  const photo = isPhoto(props.layer);
  const restylable = canRestyle(props.layer);
  return <ObjectFrame pointerEvents={!props.selected && props.animationFrame?.opacity === 0 ? 'none' : 'auto'} transform={props.animationFrame && !props.selected && !preview ? { ...t, y: t.y + props.animationFrame.offsetY } : t} objectWidth={objectWidth} width={props.width} height={props.height} accessibilityLabel={props.layer.kind === 'text' ? props.layer.text : photo ? 'Story fotoğrafı' : 'Story sticker'} accessibilityHint={photo ? "Köşeleri değiştirmek için dokun. Taşımak için sürükle; iki parmakla büyüt ve döndür." : restylable ? `${photo ? 'Köşeleri' : 'Görünümü'} değiştirmek için dokun. Düzenlemek için çift dokun veya uzun bas. Taşımak için sürükle; iki parmakla büyüt ve döndür.` : 'Seçmek için dokun, düzenlemek için çift dokun. Taşımak için sürükle; iki parmakla büyüt ve döndür.'} accessibilityActions={[{ name: 'activate', label: photo ? 'Köşeleri değiştir' : restylable ? 'Görünümü değiştir' : 'Düzenle' }, ...(photo ? [] : [{ name: 'edit', label: 'İçeriği düzenle' }]), { name: 'delete', label: 'Sil' }]} onAccessibilityAction={event => { if (!props.disabled) { if (event.nativeEvent.actionName === 'delete') props.onDelete(); else if (event.nativeEvent.actionName === 'activate' && restylable) props.onCommit(restyle(props.layer)); else if (!photo) props.onEdit(); } }} {...responder.panHandlers} style={{ opacity: preview && t.y > .9 ? .65 : props.selected ? 1 : props.animationFrame?.opacity ?? 1 }}>
    <View pointerEvents="none"><ObjectContent layer={props.layer} width={props.width} height={props.height} onError={props.onError} /></View>
  </ObjectFrame>;
}
