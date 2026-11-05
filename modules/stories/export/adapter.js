import { prepareEditorComposition } from '../editor/prepareComposition.js';
import { normalizeEditorDocument } from '../core/editorModel.js';
export const PHOTO_EXPORT_SCHEMA = 'duyona.story.photo-export';
export const MAX_OUTPUT_PIXELS = 12 * 1024 * 1024;
export const MAX_DECODE_PIXELS = 12 * 1024 * 1024;
export class PhotoExportError extends Error {
  constructor(code,message){super(message);this.name='PhotoExportError';this.code=code;}
}
const fail=(code,message)=>{throw new PhotoExportError(code,message);};
const snapshot=value=>JSON.parse(JSON.stringify(value));
const finite=value=>typeof value==='number'&&Number.isFinite(value);
export function compositionSignature(composition){
  const text=JSON.stringify(composition);let a=2166136261,b=2246822519;
  for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b^text.charCodeAt(i),3266489917);}
  return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
export function backgroundHasAlpha(color){
  if(!color||color==='transparent')return true;
  const hex=String(color).match(/^#([0-9a-f]{4}|[0-9a-f]{8})$/i);
  if(hex)return hex[1].length===4?hex[1][3].toLowerCase()!=='f':hex[1].slice(-2).toLowerCase()!=='ff';
  const alpha=String(color).match(/(?:rgba|hsla)\([^)]*[,/]\s*([\d.]+)\s*\)$/i);
  return !!alpha&&Number(alpha[1])<1;
}
export function documentFromComposition(composition){
  if(composition?.schema!=='duyona.story.composition'||composition.revision!==1)fail('SCHEMA','Düzenleme paketi desteklenmiyor.');
  const c=snapshot(composition);
  if(!c.source||!Array.isArray(c.layers)||!c.canvas)fail('SCHEMA','Düzenleme paketi eksik.');
  const mediaLayer=c.layers.find(layer=>layer.type==='media'&&layer.visible!==false);
  return {version:2,editorRevision:3,id:c.documentId,canvas:c.canvas,background:c.background?.color??'#171416',backgroundBlur:!!c.background?.blur,
    media:{id:mediaLayer?.id||`${c.documentId}-media`,kind:'media',uri:c.source.uri,type:c.source.type,width:c.source.width||0,height:c.source.height||0,fit:c.media?.fit||'cover',crop:c.media?.crop||{x:0,y:0,width:1,height:1},transform:c.media?.transform||{x:0,y:0,scale:1,rotation:0},visible:!!mediaLayer,zIndex:mediaLayer?.zIndex||0},
    layers:c.layers.filter(layer=>layer.type!=='media'),audience:'public',caption:'',
  };
}
export function adaptPhotoExport(input,options={}){
  if(!input?.schema&&!input?.media)fail('SCHEMA','Düzenleme belgesi bulunamadı.');
  const composition=input?.schema==='duyona.story.composition'?snapshot(input):prepareEditorComposition(normalizeEditorDocument(input));
  if(!Array.isArray(composition.layers))fail('SCHEMA','Düzenleme katmanları eksik.');
  composition.layers=composition.layers.filter(layer=>layer.visible!==false);
  if(composition.source?.type!=='image')fail('VIDEO_OUT_OF_SCOPE','Bu aşamada yalnızca fotoğraflar dışa aktarılır.');
  const document=documentFromComposition(composition),canvas=document.canvas;
  if(!document.id||!/^[a-zA-Z0-9_-]+$/.test(document.id))fail('DOCUMENT_ID','Geçersiz medya kimliği.');
  if(typeof document.media.uri!=='string'||!document.media.uri.trim())fail('SOURCE','Fotoğrafın kaynak dosyası bulunamadı.');
  if(!finite(canvas.width)||!finite(canvas.height)||canvas.width<=0||canvas.height<=0)fail('CANVAS','Çalışma alanının ölçüleri geçersiz.');
  const width=options.width??canvas.width,height=options.height??Math.round(width*canvas.height/canvas.width);
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>8192||height>8192||width*height>MAX_OUTPUT_PIXELS)fail('OUTPUT_SIZE','Çıktı ölçüleri desteklenen bellek sınırını aşıyor.');
  if(Math.abs(width/height-canvas.width/canvas.height)>1/Math.min(width,height))fail('ASPECT','Çıktı oranı çalışma alanıyla eşleşmeli.');
  const ids=new Set();
  for(const layer of composition.layers){
    if(!layer.id||ids.has(layer.id))fail('LAYER_ID','Katman kimlikleri benzersiz olmalı.');ids.add(layer.id);
    if(!['media','text','sticker','drawing'].includes(layer.type))fail('LAYER_TYPE','Bu katman türü fotoğraf export motorunda desteklenmiyor.');
    if(layer.type==='sticker'&&layer.stickerType==='gif')fail('ANIMATED_STICKER_UNSUPPORTED','Animasyonlu GIF fotoğraf olarak dışa aktarılamaz. GIF sticker’ını kaldır.');
    if(layer.type==='sticker'&&['poll','question','quiz'].includes(layer.stickerType)&&layer.payload?.interactive!==false)fail('INTERACTIVE_STICKER_UNSUPPORTED','Etkileşimli sticker yayını henüz desteklenmiyor. Görsel sürümünü kullan.');
    if(layer.type==='drawing'&&layer.erasures?.some(mask=>!finite(mask.radius)||mask.radius<=0||!Array.isArray(mask.points)||mask.points.some(point=>!Array.isArray(point)||point.length!==2||!point.every(finite))))fail('DRAWING','Silgi verisi geçersiz.');
    for(const key of ['x','y','rotation','scale','zIndex'])if(layer[key]!=null&&!finite(layer[key]))fail('LAYER_GEOMETRY','Katman konumu veya dönüşümü geçersiz.');
    if(layer.type==='drawing'&&(!Array.isArray(layer.points)||layer.points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(finite))))fail('DRAWING','Çizim noktaları geçersiz.');
  }
  const transparent=!!options.transparent||backgroundHasAlpha(document.background);
  if(options.transparent)document.background='transparent';
  const requested=options.format||'jpg';if(!['jpeg','jpg','png'].includes(requested))fail('FORMAT','Yalnızca JPEG ve PNG destekleniyor.');
  const format=transparent?'png':requested==='jpeg'?'jpg':requested;
  const quality=options.quality??.96;if(!finite(quality)||quality<.8||quality>1)fail('QUALITY','Fotoğraf kalitesi 0,8–1 arasında olmalı.');
  return {document,composition,documentId:document.id,sourceUri:document.media.uri,canvas,output:{width,height,format,quality,transparent,mimeType:format==='png'?'image/png':'image/jpeg'},signature:compositionSignature({composition,output:{width,height,format,quality,transparent}})};
}
