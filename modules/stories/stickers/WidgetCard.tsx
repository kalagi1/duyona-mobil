import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import type { WidgetContent, WidgetTone } from '../editor/model';
import { countdown } from './widgets';
import { storyHaptic } from '../feedback/haptics';
export function ReactionMeter({ emoji, value, tone = 'paper' }: { emoji: string; value: number; tone?: WidgetTone }) {
  const shown = Math.max(0, Math.min(1, value));
  return <View pointerEvents="none" style={{ height: 44, justifyContent: 'center', marginHorizontal: 14 }}>
    <View style={{ height: 8, borderRadius: 4, backgroundColor: tone === 'paper' ? '#B5523915' : '#FFFFFF25' }}>
      <View style={{ height: 8, width: `${shown * 100}%`, borderRadius: 4, backgroundColor: tone === 'paper' ? '#B55239' : '#FFFFFFBB' }} />
    </View>
    <Text allowFontScaling={false} style={{ position: 'absolute', left: `${shown * 100}%`, marginLeft: -14, width: 28, textAlign: 'center', fontSize: 26, lineHeight: 36 }}>{emoji}</Text>
  </View>;
}
export function SliderInput({ emoji, value = 0, tone = 'paper', scale = 1, rotation = 0, onValue, onHold, disabled }: { emoji: string; value?: number; tone?: WidgetTone; scale?: number; rotation?: number; onValue: (value: number) => void; onHold: (held: boolean) => void; disabled: boolean }) {
  const [preview, setPreview] = useState<number | null>(null);
  const input = useRef({ onValue, onHold, disabled, value, scale, rotation }), track = useRef(0), current = useRef(value), step = useRef(-1);
  const gesture = useRef<{ start: number; moved: boolean; scale: number; radians: number } | null>(null);
  useLayoutEffect(() => {
    input.current = { onValue, onHold, disabled, value, scale, rotation };
    if (disabled) { gesture.current = null; onHold(false); }
    if (preview === null) current.current = value;
  }, [onValue, onHold, disabled, value, scale, rotation, preview]);
  useEffect(() => () => { gesture.current = null; input.current.onHold(false); }, []);
  // Native handlers are registered once and read current props on touch only.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    const update = (x: number) => {
      current.current = Math.max(0, Math.min(1, x / track.current)); setPreview(current.current);
      const nextStep = Math.round(current.current * 10);
      if (nextStep !== step.current) { step.current = nextStep; storyHaptic(); }
    };
    const move = ({ dx, dy }: { dx: number; dy: number }) => {
      const active = gesture.current;
      if (!active || input.current.disabled) return;
      // PanResponder deltas are screen coordinates; the sticker may be scaled/rotated.
      const delta = (dx * Math.cos(active.radians) + dy * Math.sin(active.radians)) / active.scale;
      if (Math.abs(delta) >= 4) active.moved = true;
      update(active.start + delta);
    };
    const cancel = () => { gesture.current = null; current.current = input.current.value; setPreview(null); input.current.onHold(false); };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !input.current.disabled && track.current > 0,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => {
        if (input.current.disabled || track.current <= 0) return;
        gesture.current = { start: e.nativeEvent.locationX - 14, moved: false, scale: Math.max(.01, input.current.scale), radians: input.current.rotation };
        input.current.onHold(true); step.current = -1; update(gesture.current.start);
      },
      onPanResponderMove: (_e, state) => move(state),
      onPanResponderRelease: (_e, state) => {
        move(state);
        const active = gesture.current; gesture.current = null;
        if (active?.moved && !input.current.disabled) input.current.onValue(Math.round(current.current * 100) / 100);
        setPreview(null); input.current.onHold(false);
      },
      onPanResponderTerminate: cancel,
    });
  });
  const shown = disabled ? value : preview ?? value;
  return <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Emoji tepkisi" accessibilityHint="Kaydırıp bırakarak tepki gönder. Ekran okuyucuyla tepkiyi ayarla, ardından Tepkiyi gönder eylemini seç." accessibilityState={{ disabled }} accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: 'Tepkiyi gönder' }]} onAccessibilityAction={e => {
    if (disabled) return;
    if (e.nativeEvent.actionName === 'activate') { onValue(Math.round(current.current * 100) / 100); onHold(false); return; }
    if (!['increment', 'decrement'].includes(e.nativeEvent.actionName)) return;
    const next = Math.max(0, Math.min(1, shown + (e.nativeEvent.actionName === 'increment' ? .1 : -.1)));
    current.current = next; setPreview(next); onHold(true); storyHaptic();
  }} onLayout={e => { track.current = Math.max(0, e.nativeEvent.layout.width - 28); }} style={{ height: 44, justifyContent: 'center' }}>
    <ReactionMeter emoji={emoji} value={shown} tone={tone} />
  </View>;
}
export default function WidgetCard({content,width,height,now,counts,total,average,sliderValue,selectedOptionId,questionAnswered,onVote,onQuestion,slider,footer,onHold}:{content:WidgetContent;width:number;height:number;now?:number;counts?:Record<string,number>;total?:number|null;average?:number|null;sliderValue?:number;selectedOptionId?:string;questionAnswered?:boolean;onHold?:(held:boolean)=>void;onVote?:(id:string)=>void;onQuestion?:()=>void;slider?:React.ReactNode;footer?:React.ReactNode}){
 const [snapshotNow]=useState(()=>Date.now());
 const dark=content.tone!=='paper',bg=content.tone==='brand'?'#B55239':dark?'#171717':'#FFFFFF',fg=dark?'#FFFFFF':'#171717';
 const size=width/.74,accent=dark?'#FFFFFF':'#B55239',soft=dark?'#FFFFFF14':'#B552390C';
 const eyebrow={poll:'SENİN SEÇİMİN',question:'SANA BİR SORU VAR',slider:'BİR HİS BIRAK',countdown:'GERİ SAYIM'}[content.kind];
 const label=(text:string)=><Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={{flexShrink:1,fontSize:size*.032,color:fg,textAlign:'center'}}>{text}</Text>;
 const remaining=content.kind==='countdown'?countdown(content.endsAt,now??snapshotNow).replace('g ',':').split(':'):[];
 return <View style={{width,height,paddingHorizontal:size*.028,paddingVertical:size*.023,borderRadius:size*.045,backgroundColor:bg,gap:size*.012,justifyContent:'center',overflow:'hidden',borderWidth:1,borderColor:dark?'#FFFFFF18':'#00000008'}}>
  <Text allowFontScaling={false} numberOfLines={1} style={{fontSize:size*.021,fontWeight:'700',letterSpacing:size*.004,color:accent,textAlign:'center',opacity:.7}}>{eyebrow}</Text>
  <Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={{fontSize:size*.041,fontWeight:'700',letterSpacing:-size*.0006,color:fg,textAlign:'center'}}>{content.label}</Text>
  {content.kind==='poll'&&content.options.map(option=>{
   const percent=total?Math.round((counts?.[option.id]||0)/total*100):0,selected=selectedOptionId===option.id;
   return <Pressable key={option.id} accessibilityRole="button" accessibilityLabel={counts?`${option.label}, %${percent}${selected?', senin seçimin':''}`:option.label} accessibilityState={{disabled:!onVote,selected}} disabled={!onVote} onPressIn={()=>onHold?.(true)} onPressOut={()=>onHold?.(false)} onPress={()=>{storyHaptic();onVote?.(option.id);}} style={{flex:1,minHeight:size*.06,paddingHorizontal:size*.025,paddingVertical:3,justifyContent:'center',borderRadius:size*.024,backgroundColor:soft,overflow:'hidden',borderWidth:1,borderColor:selected?accent:'transparent'}}>
    {counts&&<View pointerEvents="none" style={{position:'absolute',left:0,top:0,bottom:0,width:`${percent}%`,backgroundColor:dark?'#FFFFFF16':'#B5523912'}}/>}
    <View style={{flexDirection:'row',alignItems:'center',gap:size*.015}}>{selected&&<Text allowFontScaling={false} style={{color:accent,fontSize:size*.028}}>✓</Text>}<Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={{flex:1,fontSize:size*.034,fontWeight:'600',color:fg,textAlign:counts?'left':'center'}}>{option.label}</Text>{counts&&<Text allowFontScaling={false} style={{color:accent,fontSize:size*.029,fontWeight:'700'}}>{percent}%</Text>}</View>
   </Pressable>;
  })}
  {content.kind==='question'&&<Pressable accessibilityRole="button" accessibilityLabel={questionAnswered?'Soru kutusu yanıtını gör':'Soru kutusuna yanıt yaz'} accessibilityState={{disabled:!onQuestion}} disabled={!onQuestion} onPressIn={()=>onHold?.(true)} onPressOut={()=>onHold?.(false)} onPress={()=>{storyHaptic();onQuestion?.();}} style={{minHeight:size*.075,padding:5,borderRadius:size*.025,backgroundColor:soft,justifyContent:'center'}}>{label(questionAnswered?'Yanıtını gör ↗':'Yanıtını yaz…')}</Pressable>}
  {content.kind==='slider'&&(slider||<View><ReactionMeter emoji={content.emoji} value={sliderValue??average??.5} tone={content.tone}/>{average!=null&&label(`Ortalama ${Math.round(average*100)}%`)}</View>)}
  {content.kind==='countdown'&&<><View style={{flexDirection:'row',gap:size*.012}}>{remaining.map((value,i)=><View key={i} style={{flex:1,paddingVertical:size*.013,borderRadius:size*.024,backgroundColor:soft,alignItems:'center',gap:2}}><Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={{color:fg,fontSize:size*.051,fontWeight:'700',fontVariant:['tabular-nums']}}>{value.padStart(2,'0')}</Text><Text allowFontScaling={false} style={{color:fg,opacity:.6,fontSize:size*.018,fontWeight:'600'}}>{['GÜN','SAAT','DK','SN'][i]}</Text></View>)}</View>{label(new Date(content.endsAt).toLocaleString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</>}
  {footer}
 </View>;
}
