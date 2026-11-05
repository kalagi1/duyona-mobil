import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { constrainTextTransform } from '../core/editorModel';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

const StoryTransformFrame = memo(function StoryTransformFrame({ layer, ratio, enabled, selected, onSelect, onEdit, onCommit, onDelete, onDragState, children }) {
  const x=useSharedValue(layer.x||0),y=useSharedValue(layer.y||0),scale=useSharedValue(layer.scale||1),angle=useSharedValue(layer.rotation||0);
  const cancelled=useSharedValue(false),outside=useSharedValue(false),dragged=useSharedValue(false),original=useSharedValue(null);
  const startX=useSharedValue(0),startY=useSharedValue(0),startScale=useSharedValue(1),startAngle=useSharedValue(0),running=useSharedValue(0),changed=useSharedValue(false);
  useEffect(()=>{ x.value=layer.x||0;y.value=layer.y||0;scale.value=layer.scale||1;angle.value=layer.rotation||0; },[layer.x,layer.y,layer.scale,layer.rotation,x,y,scale,angle]);
  const {id:layerId,type:layerType,width:layerWidth,height:layerHeight}=layer;
  const gesture=useMemo(()=>{
    const begin=bit=>{ 'worklet'; if(running.value===0){changed.value=false;cancelled.value=false;dragged.value=false;original.value={x:x.value,y:y.value,scale:scale.value,rotation:angle.value};runOnJS(onSelect)(layerId);} running.value|=bit; };
    const finish=(bit,success)=>{ 'worklet';
      if(!(running.value&bit))return;
      if(success===false)cancelled.value=true;
      running.value&=~bit;if(running.value)return;
      if(onDragState&&dragged.value)runOnJS(onDragState)(null);
      if(cancelled.value){const previous=original.value;x.value=previous.x;y.value=previous.y;scale.value=previous.scale;angle.value=previous.rotation;}
      else if(changed.value){if(outside.value&&dragged.value&&onDelete)runOnJS(onDelete)(layerId);else runOnJS(onCommit)(layerId,{x:x.value,y:y.value,scale:scale.value,rotation:angle.value});}
      changed.value=false;outside.value=false;dragged.value=false;
    };
  const pan=Gesture.Pan().enabled(enabled).minDistance(5).maxPointers(2).onStart(()=>{begin(1);dragged.value=true;if(onDragState)runOnJS(onDragState)('drag');startX.value=x.value;startY.value=y.value;}).onUpdate(event=>{
    if(layerType==='text'){const next=constrainTextTransform({width:layerWidth,height:layerHeight},{x:startX.value+event.translationX/ratio,y:startY.value+event.translationY/ratio,scale:scale.value,rotation:angle.value});x.value=next.x;y.value=next.y;}
    else{x.value=Math.max(-900,Math.min(1040,startX.value+event.translationX/ratio));y.value=Math.max(-1800,Math.min(1880,startY.value+event.translationY/ratio));}changed.value=true;
    if(layerType==='sticker'){const cx=x.value+layerWidth/2,cy=y.value+layerHeight/2;const next=cx<0||cx>1080||cy<0||cy>1920;if(next!==outside.value){outside.value=next;if(onDragState)runOnJS(onDragState)(next?'delete':'drag');}}
  }).onFinalize((_,success)=>finish(1,success));
  const pinch=Gesture.Pinch().enabled(enabled).onStart(()=>{begin(2);startScale.value=scale.value;}).onUpdate(event=>{scale.value=Math.max(.15,Math.min(8,startScale.value*event.scale));if(layerType==='text'){const next=constrainTextTransform({width:layerWidth,height:layerHeight},{x:x.value,y:y.value,scale:scale.value,rotation:angle.value});x.value=next.x;y.value=next.y;}changed.value=true;}).onFinalize((_,success)=>finish(2,success));
  const rotate=Gesture.Rotation().enabled(enabled).onStart(()=>{begin(4);startAngle.value=angle.value;}).onUpdate(event=>{angle.value=startAngle.value+event.rotation;if(layerType==='text'){const next=constrainTextTransform({width:layerWidth,height:layerHeight},{x:x.value,y:y.value,scale:scale.value,rotation:angle.value});x.value=next.x;y.value=next.y;}changed.value=true;}).onFinalize((_,success)=>finish(4,success));
  const tap=Gesture.Tap().enabled(enabled).onEnd((_,success)=>{if(success)runOnJS(onSelect)(layerId);});
  const doubleTap=Gesture.Tap().enabled(enabled&&!!onEdit).numberOfTaps(2).onEnd((_,success)=>{if(success&&onEdit)runOnJS(onEdit)(layerId);});
    return Gesture.Race(Gesture.Simultaneous(pan,pinch,rotate),Gesture.Exclusive(doubleTap,tap));
  },[enabled,ratio,onSelect,onEdit,onCommit,onDelete,onDragState,cancelled,outside,dragged,original,layerId,layerType,layerWidth,layerHeight,x,y,scale,angle,startX,startY,startScale,startAngle,running,changed]);
  const style=useAnimatedStyle(()=>({left:x.value*ratio,top:y.value*ratio,transform:[{scale:scale.value},{rotate:`${angle.value}rad`}]}));
  const width=(layer.size?.width||layer.width||1080)*ratio,height=(layer.size?.height||layer.height||1920)*ratio;
  return <GestureDetector gesture={gesture}>
    <Animated.View pointerEvents={enabled?'auto':'none'} style={[s.layer,{width,height},style]}>
      {children}
      {selected&&<View pointerEvents="none" style={s.outline}><View style={s.handle}/></View>}
    </Animated.View>
  </GestureDetector>;
});
export default StoryTransformFrame;
const s=StyleSheet.create({layer:{position:'absolute'},outline:{...StyleSheet.absoluteFill,borderWidth:1,borderColor:'#FFFFFFAA'},handle:{position:'absolute',bottom:-4,right:-4,width:8,height:8,borderRadius:4,backgroundColor:'#B55239',borderWidth:1,borderColor:'#fff'}});
