import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import type { WidgetContent } from '../editor/model';
import { countdown } from './widgets';
export function SliderInput({emoji,value=0,onValue,onHold,disabled}:{emoji:string;value?:number;onValue:(value:number)=>void;onHold:(held:boolean)=>void;disabled:boolean}){
 const [preview,setPreview]=useState(value),input=useRef({onValue,onHold,disabled}),track=useRef(1),current=useRef(value);
 useLayoutEffect(()=>{input.current={onValue,onHold,disabled};},[onValue,onHold,disabled]);
 useEffect(()=>()=>input.current.onHold(false),[]);
 // Handlers are registered once; current callbacks are read only on touch.
 // eslint-disable-next-line react-hooks/refs
 const [pan]=useState(()=>PanResponder.create({onStartShouldSetPanResponder:()=>!input.current.disabled,onPanResponderTerminationRequest:()=>false,onPanResponderGrant:e=>{current.current=Math.max(0,Math.min(1,e.nativeEvent.locationX/track.current));setPreview(current.current);input.current.onHold(true);},onPanResponderMove:e=>{current.current=Math.max(0,Math.min(1,e.nativeEvent.locationX/track.current));setPreview(current.current);},onPanResponderRelease:()=>{input.current.onHold(false);if(!input.current.disabled)input.current.onValue(Math.round(current.current*100)/100);},onPanResponderTerminate:()=>{setPreview(value);input.current.onHold(false);}}));
 return <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel="Emoji tepkisi" accessibilityValue={{min:0,max:100,now:Math.round(preview*100)}} accessibilityActions={[{name:'increment'},{name:'decrement'},{name:'activate',label:'Tepkiyi gönder'}]} onAccessibilityAction={e=>{if(!disabled){if(e.nativeEvent.actionName==='activate'){onValue(Math.round(current.current*100)/100);return;}const next=Math.max(0,Math.min(1,preview+(e.nativeEvent.actionName==='increment'?.1:-.1)));current.current=next;setPreview(next);}}} onLayout={e=>{track.current=e.nativeEvent.layout.width;}} style={{height:38,justifyContent:'center'}}><View pointerEvents="none" style={{height:8,borderRadius:4,backgroundColor:'#8885'}}/><View pointerEvents="none" style={{position:'absolute',height:8,width:`${preview*100}%`,borderRadius:4,backgroundColor:'#B55239'}}/><Text pointerEvents="none" style={{position:'absolute',left:`${preview*88}%`,fontSize:26}}>{emoji}</Text></View>;
}
export default function WidgetCard({content,width,height,now,counts,total,average,onVote,onQuestion,slider,footer,onHold}:{content:WidgetContent;width:number;height:number;now?:number;counts?:Record<string,number>;total?:number|null;average?:number|null;onHold?:(held:boolean)=>void;onVote?:(id:string)=>void;onQuestion?:()=>void;slider?:React.ReactNode;footer?:React.ReactNode}){
 const dark=content.tone!=='paper',bg=content.tone==='brand'?'#B55239':dark?'#171717':'#FFFFFF',fg=dark?'#FFFFFF':'#171717';
 const size=width/.74;
 const label=(text:string)=><Text allowFontScaling={false} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.75} style={{flexShrink:1,fontSize:size*.037,color:fg,textAlign:'center'}}>{text}</Text>;
 return <View style={{width,height,paddingHorizontal:size*.025,paddingVertical:size*.018,borderRadius:size*.025,backgroundColor:bg,gap:size*.012,justifyContent:'center',overflow:'hidden'}}>
  <Text allowFontScaling={false} numberOfLines={2} style={{fontSize:size*.041,fontWeight:'800',color:fg,textAlign:'center'}}>{content.label}</Text>
  {content.kind==='poll'&&content.options.map(option=><Pressable key={option.id} accessibilityRole="button" accessibilityLabel={option.label} disabled={!onVote} onPressIn={()=>onHold?.(true)} onPressOut={()=>onHold?.(false)} onPress={()=>onVote?.(option.id)} style={{flex:1,minHeight:size*.07,padding:2,justifyContent:'center',borderRadius:7,backgroundColor:dark?'#ffffff22':'#B5523915'}}>{label(`${option.label}${counts?` · ${total?Math.round((counts[option.id]||0)/total*100):0}%`:''}`)}</Pressable>)}
  {content.kind==='question'&&<Pressable accessibilityRole="button" accessibilityLabel="Soru kutusuna yanıt yaz" disabled={!onQuestion} onPressIn={()=>onHold?.(true)} onPressOut={()=>onHold?.(false)} onPress={onQuestion} style={{padding:8,borderRadius:8,backgroundColor:dark?'#ffffff22':'#0000000d'}}>{label('Yanıtını yaz…')}</Pressable>}
  {content.kind==='slider'&&(slider||<View><Text allowFontScaling={false} style={{fontSize:size*.065,textAlign:'center'}}>{content.emoji}</Text><View style={{height:7,borderRadius:4,backgroundColor:dark?'#ffffff44':'#B5523944'}}/>{average!=null&&label(`Ortalama ${Math.round(average*100)}%`)}</View>)}
  {content.kind==='countdown'&&<>{label(now===undefined?'GERİ SAYIM':countdown(content.endsAt,now))}{label(new Date(content.endsAt).toLocaleString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</>}
  {footer}
 </View>;
}
