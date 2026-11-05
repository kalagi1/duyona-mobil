import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import StoryStroke from './StoryStroke';
import { MAX_STROKE_POINTS } from '../core/editorModel';

export default function StoryDrawTool({ enabled, ratio, color, width, erasing, brushKind = 'pen', onStroke, onErase, onErasePreview }) {
  const points=useRef([]),frame=useRef(null),[preview,setPreview]=useState([]);
  useEffect(()=>()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);},[]);
  // eslint-disable-next-line react-hooks/refs -- PanResponder stores these callbacks and reads refs only when touch events arrive.
  const responder=useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponder:()=>enabled,onMoveShouldSetPanResponder:()=>enabled,
    onPanResponderGrant:event=>{points.current=[[event.nativeEvent.locationX/ratio,event.nativeEvent.locationY/ratio]];setPreview([...points.current]);if(erasing)onErasePreview?.({points:[...points.current],radius:width*1.5});},
    onPanResponderMove:event=>{
      const p=[event.nativeEvent.locationX/ratio,event.nativeEvent.locationY/ratio],last=points.current.at(-1);
      if(points.current.length>=MAX_STROKE_POINTS||Math.hypot(p[0]-last[0],p[1]-last[1])<4)return;
      points.current.push(p);if(frame.current===null)frame.current=requestAnimationFrame(()=>{frame.current=null;setPreview([...points.current]);if(erasing)onErasePreview?.({points:[...points.current],radius:width*1.5});});
    },
    onPanResponderRelease:()=>{
      if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;
      const stroke=points.current.length===1?[points.current[0],[points.current[0][0]+.1,points.current[0][1]+.1]]:points.current;
      if(stroke.length){if(erasing)onErase(stroke,width*1.5);else onStroke(stroke,color,width,brushKind);}points.current=[];setPreview([]);onErasePreview?.(null);
    },
    onPanResponderTerminate:()=>{if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;points.current=[];setPreview([]);onErasePreview?.(null);},
  }),[enabled,ratio,color,width,erasing,brushKind,onStroke,onErase,onErasePreview]);
  return <View pointerEvents={enabled?'auto':'none'} style={StyleSheet.absoluteFill} {...responder.panHandlers}>
    {erasing ? <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 1080 1920">{preview.length > 0 && <Circle cx={preview.at(-1)[0]} cy={preview.at(-1)[1]} r={width * 1.5} fill="#FFFFFF22" stroke="#FFFFFF" strokeWidth={3} />}</Svg> : <StoryStroke layer={{ id: 'live', points: preview, color, strokeWidth: width, brushKind }} />}
  </View>;
}
