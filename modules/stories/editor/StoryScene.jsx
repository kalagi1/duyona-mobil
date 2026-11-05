import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import StoryStroke from './StoryStroke';
import StoryStickerContent from './StoryStickerContent';
import { normalizeEditorDocument } from '../core/editorModel';
import { buildScenePlan } from '../export/sceneBuilder';
import { textSurface, textTypography } from './textStyles';

export const LayerContent = memo(function LayerContent({ layer, ratio, eraserPreview, onAssetLoad, onAssetError }) {
  if (layer.type === 'drawing') return <StoryStroke layer={layer} eraserPreview={eraserPreview} />;
  if (layer.type === 'sticker') return <StoryStickerContent layer={layer} ratio={ratio} onAssetLoad={onAssetLoad} onAssetError={onAssetError} />;
  const sticker = false;
  const fontSize = (layer.fontSize || 72) * ratio;
  return <View pointerEvents="none" style={{ width: '100%', height: '100%', justifyContent: sticker ? 'center' : 'flex-start', ...textSurface(layer,ratio), borderRadius: (sticker ? 18 : 10) * ratio }}>
    <Text allowFontScaling={layer.type==='text'?false:undefined} style={layer.type==='text'?textTypography(layer,ratio):{ color: layer.color || '#fff', fontFamily: layer.fontFamily || 'Roboto', fontSize, lineHeight: fontSize * (layer.lineHeight || 1.3), fontWeight: layer.bold ? '700' : '400', fontStyle: layer.italic ? 'italic' : 'normal', textAlign: layer.align || 'center', letterSpacing: (layer.letterSpacing || 0) * ratio,
      ...(layer.shadow ? { textShadowColor: '#000B', textShadowRadius: 5 * ratio, textShadowOffset: { width: ratio, height: 2 * ratio } } : {}) }}>{layer.text}</Text>
  </View>;
});
export function StaticLayerFrame({ layer, ratio, children, onLayout }) {
  return <View collapsable={false} onLayout={onLayout} pointerEvents="none" style={{ position: 'absolute', left: (layer.x || 0) * ratio, top: (layer.y || 0) * ratio, width: (layer.size?.width || layer.width || 1080) * ratio, height: (layer.size?.height || layer.height || 1920) * ratio, transform: [{ scale: layer.scale || 1 }, { rotate: `${layer.rotation || 0}rad` }] }}>{children}</View>;
}
export default function StoryScene(props) {
  return props.document.media.type==='image'?<PhotoScene {...props}/>:<RenderScene {...props}/>;
}
function PhotoScene(props) {
  const [photoSource,setPhotoSource]=useState(null);
  const uri=props.document.media.uri,errorHandler=useRef(props.onMediaError),decodeWidth=props.photoDecodeOptions?.maxWidth||2160,decodeHeight=props.photoDecodeOptions?.maxHeight||3840;
  useEffect(()=>{errorHandler.current=props.onMediaError;},[props.onMediaError]);
  useEffect(()=>{
    let active=true,loaded=null;
    Image.loadAsync(uri,{maxWidth:decodeWidth,maxHeight:decodeHeight}).then(image=>{
      if(!active){image.release?.();return;}loaded=image;setPhotoSource(image);
    }).catch(error=>{if(active)errorHandler.current?.(error);});
    return()=>{active=false;loaded?.release?.();};
  },[uri,decodeWidth,decodeHeight]);
  return <RenderScene {...props} photoSource={photoSource}/>;
}
function RenderScene({ document, width, renderFrame, videoContent, videoPoster, photoSource, onMediaLoad, onBackgroundLoad, onMediaError, onRenderPlan, eraserPreview, onAssetLoad, onAssetError }) {
  const scene = useMemo(()=>normalizeEditorDocument(document),[document]);
  const plan=useMemo(()=>buildScenePlan(scene,width,photoSource?{width:photoSource.width,height:photoSource.height}:undefined),[scene,width,photoSource]);
  const {ratio,height,geometry,layers}=plan;
  useEffect(()=>{if(scene.media.type!=='image'||photoSource||(scene.media.visible===false&&!scene.backgroundBlur))onRenderPlan?.(plan);},[onRenderPlan,plan,scene.media.type,scene.media.visible,scene.backgroundBlur,photoSource]);
  const frame = renderFrame || ((layer, children) => <StaticLayerFrame key={layer.id} layer={layer} ratio={ratio}>{children}</StaticLayerFrame>);
  return <View collapsable={false} style={{ width, height, overflow: 'hidden', backgroundColor: scene.background }}>
    {scene.backgroundBlur && (scene.media.type !== 'image' || photoSource) && <Image pointerEvents="none" source={scene.media.type === 'image' ? photoSource : videoPoster || (scene.media.previewUri ? { uri: scene.media.previewUri } : null)} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={plan.background.blurRadius} allowDownscaling onLoad={onBackgroundLoad} onError={onMediaError} />}
    {layers.map(layer => frame(layer, layer.type === 'media' ? <View style={{ width, height, overflow: 'hidden' }}><View style={{ position: 'absolute', ...geometry }}>{scene.media.type === 'video' ? videoContent : photoSource && <Image source={photoSource} style={StyleSheet.absoluteFill} contentFit="fill" allowDownscaling enforceEarlyResizing onLoad={onMediaLoad} onError={onMediaError} />}</View></View> : <LayerContent layer={layer} ratio={ratio} eraserPreview={eraserPreview} onAssetLoad={onAssetLoad} onAssetError={onAssetError} />))}
  </View>;
}
