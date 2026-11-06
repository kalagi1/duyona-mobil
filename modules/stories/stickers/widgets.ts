import type { StickerContent, WidgetContent } from '../editor/model';
export const WIDGET_KINDS = ['poll','question','slider','countdown'] as const;
export function isWidget(content: StickerContent): content is WidgetContent { return (WIDGET_KINDS as readonly string[]).includes(content.kind); }
export function validWidget(c: any): c is WidgetContent {
  if(!c||!WIDGET_KINDS.includes(c.kind)||typeof c.label!=='string'||!c.label.trim()||c.label.length>120||!['paper','brand','dark'].includes(c.tone))return false;
  const keys=['kind','label','tone',...(c.kind==='poll'?['options']:c.kind==='slider'?['emoji']:c.kind==='countdown'?['endsAt']:[])];
  if(Object.keys(c).some(key=>!keys.includes(key)))return false;
  if(c.kind==='poll')return Array.isArray(c.options)&&c.options.length>=2&&c.options.length<=4&&new Set(c.options.map((o:any)=>o?.id)).size===c.options.length&&c.options.every((o:any)=>typeof o?.id==='string'&&/^[a-z0-9-]{1,40}$/.test(o.id)&&typeof o.label==='string'&&!!o.label.trim()&&o.label.length<=60&&Object.keys(o).every(k=>['id','label'].includes(k)));
  if(c.kind==='slider')return typeof c.emoji==='string'&&c.emoji.length<=32&&/^[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0E\uFE0F\u200D\u{E0020}-\u{E007F}0-9#*\u20E3]+$/u.test(c.emoji)&&/[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(c.emoji);
  if(c.kind==='countdown')return typeof c.endsAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(c.endsAt)&&Number.isFinite(Date.parse(c.endsAt))&&new Date(c.endsAt).toISOString()===c.endsAt;
  return true;
}
export function widgetSize(content: WidgetContent) { return { width:.74, height:(content.kind==='poll'?.22+content.options.length*.13:content.kind==='countdown'?.36:.38)*9/16 }; }
export function hasWidgets(layers: readonly {kind:string;content?:StickerContent}[]) { return layers.some(l=>l.kind==='sticker'&&l.content&&isWidget(l.content)); }
export function countdown(endsAt:string, now:number) {
  const seconds=Math.max(0,Math.ceil((Date.parse(endsAt)-now)/1000));
  const days=Math.floor(seconds/86400),hours=Math.floor(seconds/3600)%24,minutes=Math.floor(seconds/60)%60;
  return `${days}g ${String(hours).padStart(2,'0')}:${String(minutes).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
}
