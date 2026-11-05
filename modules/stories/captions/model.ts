import type { Layer } from '../editor/model';
export type CaptionCue = Readonly<{id:string;text:string;startMs:number;endMs:number}>;
export type Captions = Readonly<{language:string;burnIn:boolean;cues:readonly CaptionCue[];style:'solid'|'paper'|'outline';fontSize:number;fontId:'classic'|'modern'|'typewriter';x:number;y:number;scale:number;rotation:number}>;
export function validateCaptions(c:Captions,durationMs:number):void {
 if(!c||typeof c.language!=='string'||!c.language.trim()||c.language.length>20||!Array.isArray(c.cues)||c.cues.length>80||typeof c.burnIn!=='boolean'||!['solid','paper','outline'].includes(c.style)||!['classic','modern','typewriter'].includes(c.fontId)||![c.x,c.y,c.scale,c.rotation,c.fontSize].every(Number.isFinite)||c.x<.15||c.x>.85||c.y<.15||c.y>.8||c.scale<.5||c.scale>1.5||c.fontSize<.035||c.fontSize>.07||Math.abs(c.rotation)>Math.PI)throw new Error('Altyazı stili veya güvenli alan geçersiz.');
 let end=0;const ids=new Set<string>();
 for(const cue of c.cues){if(!cue||typeof cue.id!=='string'||cue.id.length>100||!/^[a-z0-9-]+$/.test(cue.id)||ids.has(cue.id)||typeof cue.text!=='string'||!cue.text.trim()||cue.text.length>180||![cue.startMs,cue.endMs].every(Number.isFinite)||cue.startMs<end||cue.endMs<=cue.startMs||cue.endMs>durationMs+1)throw new Error('Altyazı satırları sıralı, çakışmayan ve video süresi içinde olmalı.');ids.add(cue.id);end=cue.endMs;}
}
export function captionLayer(c:Captions,cue:CaptionCue):Extract<Layer,{kind:'text'}>{return{id:cue.id,kind:'text',text:cue.text,width:.76,fontId:c.fontId,fontSize:c.fontSize,color:c.style==='paper'?'#171717':'#FFFFFF',background:c.style==='paper'?'#FFFFFF':c.style==='solid'?'#171717':null,alignment:'center',transform:{x:c.x,y:c.y,scale:c.scale,rotation:c.rotation}};}
export function activeCaption(c:Captions|null|undefined,timeMs:number):CaptionCue|undefined{return c?.cues.find(cue=>timeMs>=cue.startMs&&timeMs<cue.endMs);}
export function defaultCaptions(cues:readonly CaptionCue[],language='tr-TR'):Captions{return{cues,language,burnIn:true,style:'solid',fontId:'modern',fontSize:.05,x:.5,y:.72,scale:1,rotation:0};}
