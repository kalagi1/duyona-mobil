import { stickerAssetUri } from '../editor/stickers';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PixelRatio, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import StoryScene from '../editor/StoryScene';
import ExportLayerRenderer from './layerRenderer';
import { preparePhotoFonts } from './fonts';
import { sceneLayers } from '../core/editorModel';
import { buildScenePlan, compareScenePlans, sourceDecodeBounds } from './sceneBuilder';

export default function PhotoExportScene({job}){
  const {spec}=job,shot=useRef(null),mounted=useRef(false),started=useRef(false),gate=useRef({layout:false,main:spec.document.media.visible===false,background:!spec.document.backgroundBlur,frames:new Set(),assets:new Set(),plan:null});
  const [fontsReady,setFontsReady]=useState(false);
  const density=Math.max(1,PixelRatio.get()),width=spec.output.width/density,ratio=width/spec.canvas.width,height=spec.output.height/density;
  const decode=sourceDecodeBounds(spec),expectedFrames=sceneLayers(spec.document).map(layer=>layer.id),expectedAssets=sceneLayers(spec.document).filter(stickerAssetUri).map(layer=>layer.id);
  useEffect(()=>{
    mounted.current=true;
    preparePhotoFonts(spec.document.layers).then(()=>{if(mounted.current)setFontsReady(true);}).catch(error=>{if(mounted.current)job.fail(error);});
    return()=>{mounted.current=false;};
  },[job,spec.document.layers]);
  const maybeCapture=useCallback(()=>{
    const ready=gate.current;
    if(started.current||!mounted.current||!ready.layout||!ready.main||!ready.background||!ready.plan||expectedFrames.some(id=>!ready.frames.has(id))||expectedAssets.some(id=>!ready.assets.has(id)))return;
    started.current=true;
    void (async()=>{
      try{
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        if(!mounted.current)return;
        const result=await captureRef(shot,{width:spec.output.width,height:spec.output.height,format:spec.output.format,quality:spec.output.quality,result:'tmpfile'});
        // The bridge owns late results too, so a timeout/unmount cannot leak a file.
        job.complete(result);
      }catch(error){job.fail(error);}
    })();
  },[expectedAssets,expectedFrames,job,spec.output]);
  const renderedPlan=useCallback(plan=>{
    // Compare in canonical units, including native-decoded source orientation.
    const expected=buildScenePlan(spec.document,spec.output.width,plan.sourceSize);
    const comparison=compareScenePlans(expected,plan);
    if(!comparison.matches){job.fail(new Error(`Sahne doğrulanamadı: ${comparison.differences.join(', ')}`));return;}
    gate.current.plan=plan;maybeCapture();
  },[job,maybeCapture,spec.document,spec.output.width]);
  const renderFrame=(layer,children)=><ExportLayerRenderer key={layer.id} layer={layer} ratio={ratio} onLayout={()=>{gate.current.frames.add(layer.id);maybeCapture();}}>{children}</ExportLayerRenderer>;
  if(!fontsReady)return null;
  return <View ref={shot} collapsable={false} onLayout={()=>{gate.current.layout=true;maybeCapture();}} style={{width,height,overflow:'hidden',backgroundColor:spec.document.background}}>
    <StoryScene document={spec.document} width={width} photoDecodeOptions={decode} renderFrame={renderFrame} onRenderPlan={renderedPlan} onAssetLoad={id=>{gate.current.assets.add(id);maybeCapture();}} onAssetError={()=>job.fail(new Error('Sticker görseli yüklenemedi. Bağlantını kontrol edip tekrar dene.'))} onMediaLoad={()=>{gate.current.main=true;maybeCapture();}} onBackgroundLoad={()=>{gate.current.background=true;maybeCapture();}} onMediaError={error=>job.fail(error instanceof Error?error:new Error('Fotoğraf çözümlenemedi.'))}/>
  </View>;
}
