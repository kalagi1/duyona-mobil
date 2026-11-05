import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PixelRatio, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { LayerContent, StaticLayerFrame } from '../../editor/StoryScene';
import { preparePhotoFonts } from '../fonts';
export function VideoOverlayScene({job}){
  const shot=useRef(null),ready=useRef({layout:false,frames:new Set(),started:false}),mounted=useRef(false),[fonts,setFonts]=useState(false);
  const {layers,width,height}=job.spec,ratio=1/Math.max(1,PixelRatio.get());
  useEffect(()=>{mounted.current=true;preparePhotoFonts(layers).then(()=>{if(mounted.current)setFonts(true);}).catch(job.fail);return()=>{mounted.current=false;};},[job,layers]);
  const capture=()=>{
    const gate=ready.current;if(!mounted.current||gate.started||!gate.layout||layers.some(l=>!gate.frames.has(l.id)))return;gate.started=true;
    void(async()=>{try{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(!mounted.current)return;const uri=await captureRef(shot,{width,height,format:'png',result:'tmpfile'});job.complete(uri);}catch(e){job.fail(e);}})();
  };
  if(!fonts)return null;
  return <View ref={shot} collapsable={false} style={{width:width*ratio,height:height*ratio,backgroundColor:'transparent',overflow:'hidden'}} onLayout={()=>{ready.current.layout=true;capture();}}>{layers.map(layer=><StaticLayerFrame key={layer.id} layer={layer} ratio={ratio} onLayout={()=>{ready.current.frames.add(layer.id);capture();}}><LayerContent layer={layer} ratio={ratio}/></StaticLayerFrame>)}</View>;
}
export default function VideoOverlayHost({renderer}){
  const job=useSyncExternalStore(renderer.subscribe,renderer.getSnapshot,renderer.getSnapshot);useEffect(()=>renderer.attach(),[renderer]);
  return job?<View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={{position:'absolute',left:0,top:0}}><VideoOverlayScene key={job.spec.signature} job={job}/></View>:null;
}
