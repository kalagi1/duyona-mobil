import { mediaGeometry, normalizeEditorDocument, sceneLayers } from '../core/editorModel.js';
import { MAX_DECODE_PIXELS } from './adapter.js';

export function buildScenePlan(input,width,sourceSize){
  const document=normalizeEditorDocument(input),canvas=document.canvas,ratio=width/canvas.width,height=canvas.height*ratio;
  const source={...document.media,width:sourceSize?.width||document.media.width,height:sourceSize?.height||document.media.height};
  const geometry=mediaGeometry(source,width,height),layers=sceneLayers(document);
  return {canvas:{...canvas},sourceSize:sourceSize?{...sourceSize}:undefined,width,height,ratio,background:{color:document.background,blur:!!document.backgroundBlur,blurRadius:(document.backgroundBlurRadius??105)*ratio},geometry,layers,
    frames:layers.map(layer=>({id:layer.id,type:layer.type,left:(layer.x||0)*ratio,top:(layer.y||0)*ratio,width:(layer.size?.width||layer.width||canvas.width)*ratio,height:(layer.size?.height||layer.height||canvas.height)*ratio,scale:layer.scale||1,rotation:layer.rotation||0,zIndex:layer.zIndex||0,
      text:layer.text,payload:layer.payload,fontFamily:layer.fontFamily||'Roboto',fontSize:(layer.fontSize||72)*ratio,lineHeight:layer.lineHeight||1.3,letterSpacing:(layer.letterSpacing||0)*ratio,color:layer.color,background:layer.background,bold:!!layer.bold,italic:!!layer.italic,shadow:!!layer.shadow,align:layer.align||'center',strokeWidth:(layer.strokeWidth||layer.width||10)*ratio,points:layer.points,brushKind:layer.brushKind,erasures:layer.erasures})),
  };
}
export function sourceDecodeBounds(spec){
  const plan=buildScenePlan(spec.document,spec.output.width),aspect=(spec.document.media.width||plan.geometry.width)/(spec.document.media.height||plan.geometry.height);
  let width=Math.min(spec.document.media.width||Infinity,Math.ceil(Math.max(spec.output.width,plan.geometry.width*(spec.document.media.transform.scale||1))));
  let height=width/aspect;
  if(spec.sourceMetadata?.orientation===null){const side=Math.min(Math.sqrt(MAX_DECODE_PIXELS),Math.max(width,height));width=side;height=side;}
  if(height*width>MAX_DECODE_PIXELS){const factor=Math.sqrt(MAX_DECODE_PIXELS/(width*height));width*=factor;height*=factor;}
  return {maxWidth:Math.max(1,Math.floor(width)),maxHeight:Math.max(1,Math.floor(height))};
}
export function compareScenePlans(editor,output,tolerance=1e-5){
  const differences=[];
  const normalize=plan=>({canvas:plan.canvas,background:{...plan.background,blurRadius:plan.background.blurRadius/plan.ratio},geometry:Object.fromEntries(Object.entries(plan.geometry).map(([k,v])=>[k,v/plan.ratio])),frames:plan.frames.map(frame=>({...frame,...Object.fromEntries(['left','top','width','height','fontSize','letterSpacing','strokeWidth'].map(key=>[key,frame[key]/plan.ratio]))}))});
  const compare=(a,b,path)=>{if(typeof a==='number'&&typeof b==='number'){if(Math.abs(a-b)>tolerance)differences.push(path);return;}if(a&&b&&typeof a==='object'&&typeof b==='object'){const keys=new Set([...Object.keys(a),...Object.keys(b)]);for(const key of keys)compare(a[key],b[key],`${path}.${key}`);return;}if(a!==b)differences.push(path);};
  compare(normalize(editor),normalize(output),'scene');return {matches:differences.length===0,differences};
}
