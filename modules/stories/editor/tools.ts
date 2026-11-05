import { centeredTransform } from '../core/composition';
import type { Layer, StickerContent, Transform } from './model';
export type TextLayer = Extract<Layer, { kind: 'text' }>;
export type ObjectLayer = Exclude<Layer, { kind: 'stroke' }>;
export const FONT_IDS = ['classic', 'modern', 'serif', 'typewriter', 'handwritten'] as const;
export const COLORS = ['#FFFFFF', '#171717', '#B55239', '#F5CB63', '#EF839C', '#A790DD', '#76C7CE', '#9FD49D'];
export const newLayerId = () => `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
export function newText(): TextLayer {
  return { id: newLayerId(), kind: 'text', text: '', fontId: 'classic', color: '#FFFFFF', background: null, alignment: 'center', fontSize: .055, width: .84, transform: centeredTransform() };
}
export function newSticker(content: StickerContent, aspect = 1): ObjectLayer {
  const width = content.kind === 'emoji' || content.kind === 'gif' ? .32 : Math.max(.25, Math.min(.78, Array.from(content.label).length * .032 + .16));
  return { id: newLayerId(), kind: 'sticker', content, transform: centeredTransform(), width, height: content.kind === 'emoji' || content.kind === 'gif' ? width * 9 / 16 / Math.max(.2, Math.min(5, aspect)) : .07 };
}
export function safeLink(input: string): string {
  const url = new URL(input.includes('://') ? input.trim() : `https://${input.trim()}`);
  if (!['https:', 'http:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) throw new Error('Geçerli bir http veya https bağlantısı gir.');
  return url.toString();
}
export function layerTransform(value: Transform): Transform {
  return { x: Math.max(0, Math.min(1, value.x)), y: Math.max(0, Math.min(1, value.y)), scale: Math.max(.25, Math.min(5, value.scale)), rotation: Math.atan2(Math.sin(value.rotation), Math.cos(value.rotation)) };
}
