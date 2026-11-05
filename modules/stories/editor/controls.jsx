import { STORY } from '../theme';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
export const EDITOR_COLORS=['#FFFFFF','#171416','#B55239','#F2C38B','#D4E1CB','#A7C6D9','#D9C8EC','#E69CA4'];
export function Pill({ children, onPress, active, disabled, label }) { return <Pressable accessibilityRole="button" accessibilityLabel={label || (typeof children==='string'?children:undefined)} accessibilityState={{selected:!!active,disabled:!!disabled}} disabled={disabled} onPress={onPress} style={[s.pill,active&&s.active,disabled&&{opacity:.4}]}><Text style={[s.text,active&&s.activeText]}>{children}</Text></Pressable>; }
export function ColorPalette({ value,onChange }) { return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>{EDITOR_COLORS.map(color=><Pressable key={color} accessibilityRole="button" accessibilityLabel={`Renk ${color}`} accessibilityState={{selected:value===color}} onPress={()=>onChange(color)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><View style={{width:28,height:28,borderRadius:14,backgroundColor:color,borderWidth:value===color?3:1,borderColor:value===color?'#B55239':'#FFFFFF55'}}/></Pressable>)}</ScrollView>; }
export function Stepper({label,value,onChange,min=0,max=100,step=1}){return <View style={s.stepper}><Text style={s.small}>{label}: {Math.round(value*100)/100}</Text><Pill label={`${label} azalt`} onPress={()=>onChange(Math.max(min,value-step))}>−</Pill><Pill label={`${label} artır`} onPress={()=>onChange(Math.min(max,value+step))}>+</Pill></View>;}
export function ValueSlider({label,value,min=0,max=1,onChange,onCommit,disabled=false,touchHeight=44,dark=false}){
  const width=useRef(1),current=useRef(value),[draft,setDraft]=useState(null),active=useRef(false);
  const callbacks=useRef({onChange,onCommit,min,max});
  useEffect(()=>{callbacks.current={onChange,onCommit,min,max};if(!active.current)current.current=value;},[onChange,onCommit,min,max,value]);
  // eslint-disable-next-line react-hooks/refs -- PanResponder stores these callbacks and reads refs only when touch events arrive.
  const responder=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>!disabled,onMoveShouldSetPanResponder:()=>!disabled,
    onPanResponderGrant:e=>{active.current=true;const {min,max,onChange}=callbacks.current;current.current=min+Math.max(0,Math.min(1,e.nativeEvent.locationX/width.current))*(max-min);setDraft(current.current);onChange?.(current.current);},
    onPanResponderMove:e=>{const {min,max,onChange}=callbacks.current;current.current=min+Math.max(0,Math.min(1,e.nativeEvent.locationX/width.current))*(max-min);setDraft(current.current);onChange?.(current.current);},
    onPanResponderRelease:()=>{active.current=false;callbacks.current.onCommit?.(current.current);setDraft(null);},
    onPanResponderTerminate:()=>{active.current=false;setDraft(null);},
  }),[disabled]);
  const percent=Math.max(0,Math.min(1,((draft??value)-min)/(max-min||1)))*100;
  return <View accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{min,max,now:draft??value}} accessibilityActions={[{name:'increment'},{name:'decrement'}]} onAccessibilityAction={event=>{const next=Math.max(min,Math.min(max,value+(event.nativeEvent.actionName==='increment'?1:-1)*(max-min)/20));onChange?.(next);onCommit?.(next);}} onLayout={e=>{width.current=e.nativeEvent.layout.width;}} style={[s.slider,{height:touchHeight}]} {...responder.panHandlers}><View pointerEvents="none" style={[s.track,dark&&s.darkTrack]}/><View pointerEvents="none" style={[s.fill,{width:`${percent}%`}]}/><View pointerEvents="none" style={[s.knob,{left:`${percent}%`}]}/></View>;
}
const s=StyleSheet.create({pill:{minHeight:44,paddingHorizontal:12,borderRadius:18,backgroundColor:STORY.soft,justifyContent:'center',alignItems:'center'},active:{backgroundColor:'#B55239'},text:{color:STORY.ink,fontSize:13,fontWeight:'600'},activeText:{color:STORY.white},small:{color:STORY.muted,fontSize:12},row:{flexDirection:'row',gap:10,alignItems:'center',paddingVertical:8},stepper:{flexDirection:'row',gap:8,alignItems:'center'},slider:{height:36,justifyContent:'center',marginHorizontal:8},track:{height:3,backgroundColor:STORY.line,borderRadius:2},darkTrack:{backgroundColor:'#FFFFFF35'},fill:{position:'absolute',left:0,height:3,backgroundColor:'#B55239'},knob:{position:'absolute',width:14,height:14,borderRadius:7,backgroundColor:'#fff',marginLeft:-7}});
