import { prepareEditorComposition } from '../../editor/prepareComposition.js';
import { normalizeEditorDocument, sceneLayers } from '../../core/editorModel.js';
import { adaptPhotoExport, documentFromComposition, compositionSignature, PhotoExportError } from '../adapter.js';
import { buildScenePlan } from '../sceneBuilder.js';
export const VIDEO_EXPORT_SCHEMA='duyona.story.video-export';
const fail=(code,message)=>{throw new PhotoExportError(code,message);};
export function normalizeVideoRange(media,durationMs,fps=30){
  if(!Number.isFinite(durationMs)||durationMs<100)fail('DURATION','Video süresi okunamadı.');
  const number=(v,fallback)=>Number.isFinite(v)?v:fallback;
  const startMs=Math.max(0,Math.min(durationMs,number(media.trimStartMs,0)));
  const endMs=Math.max(0,Math.min(durationMs,number(media.trimEndMs>0?media.trimEndMs:durationMs,durationMs)));
  if(endMs-startMs<Math.max(1,1000/fps))fail('RANGE','En az bir karelik geçerli video aralığı seç.');
  const desired=number(media.coverTimeMs,startMs),coverSourceMs=Math.max(startMs,Math.min(endMs-1000/fps,desired));
  return{startMs,endMs,durationMs:endMs-startMs,coverSourceMs,coverTimeMs:coverSourceMs-startMs};
}
export function adaptVideoExport(input,source){
  const composition=input?.schema?JSON.parse(JSON.stringify(input)):prepareEditorComposition(normalizeEditorDocument(input));
  if(composition.source?.type!=='video')fail('MEDIA_TYPE','Video belgesi gerekli.');
  if(source?.hdr)fail('HDR_UNSUPPORTED','HDR video bu sürümde desteklenmiyor. SDR video seç.');
  if(!(source?.width>0&&source?.height>0))fail('SOURCE','Video boyutları okunamadı.');
  // Reuse the photo schema/layer validation without invoking photo export.
  const imageComposition={...composition,source:{...composition.source,type:'image'}};
  adaptPhotoExport(imageComposition);
  if(source.width*source.height>4096*2160||Math.max(source.width,source.height)>4096)fail('SOURCE_TOO_LARGE','4K üzerindeki videolar bu sürümde desteklenmiyor. Daha küçük bir kaynak seç.');
  const document=documentFromComposition(composition);
  const fps=Number.isFinite(source.fps)&&source.fps>0?source.fps:30;
  if(fps>120)fail('FPS_UNSUPPORTED','120 FPS üzerindeki videolar bu cihaz akışında desteklenmiyor.');
  document.media={...document.media,width:source.width,height:source.height,muted:!!composition.media.muted};
  const {width,height}=document.canvas;
  if(width%2||height%2||width*height>4194304)fail('OUTPUT_SIZE','H.264 için çift piksel ölçüleri ve en fazla 4 MP canvas gerekli.');
  const range=normalizeVideoRange(composition.media,source.durationMs,fps);
  // Cover lives separately from trim in the current v1 composition.
  const coverRange=normalizeVideoRange({...composition.media,coverTimeMs:composition.cover?.timeMs},source.durationMs,fps);
  Object.assign(range,{coverSourceMs:coverRange.coverSourceMs,coverTimeMs:coverRange.coverTimeMs});
  const plan=buildScenePlan(document,width),layers=sceneLayers(document),mediaAt=layers.findIndex(l=>l.type==='media');
  const under=mediaAt<0?[]:layers.slice(0,mediaAt),over=mediaAt<0?layers:layers.slice(mediaAt+1);
  const t=document.media.transform;
  const output={width,height,format:'mp4',mimeType:'video/mp4',fps,bitrate:Math.max(2_000_000,Math.min(16_000_000,Math.round(width*height*fps*.13))),hasAudio:!!source.hasAudio&&!document.media.muted,...range};
  return{document,composition,documentId:document.id,sourceUri:document.media.uri,source,output,under,over,geometry:plan.geometry,transform:{...t},blur:document.backgroundBlur,blurRadius:plan.background.blurRadius,visible:document.media.visible!==false,background:document.background,signature:compositionSignature({composition,output})};
}
