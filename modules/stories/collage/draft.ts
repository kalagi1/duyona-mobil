import { centeredTransform } from '../core/composition';
import type { PhotoAsset } from '../core/media';
import type { Transform } from '../editor/model';
import { collageTemplates, makeCollage, type CollageTemplate } from './templates';
export type LayoutSlot = Readonly<{ photo: PhotoAsset; transform: Transform }>;
export type LayoutDraft = Readonly<{ templateId: string; slots: readonly (LayoutSlot | null)[]; selected: number }>;
export const cameraTemplates = (): readonly CollageTemplate[] => [2,3,4,6].flatMap(collageTemplates);
export const emptyLayout = (): LayoutDraft => ({ templateId: 'grid-4', slots: Array(6).fill(null), selected: 0 });
export function layoutTemplate(draft: LayoutDraft) {
  const template = cameraTemplates().find(item => item.id === draft.templateId);
  if (!template) throw new Error('Geçersiz Layout şablonu.');
  return template;
}
export function chooseLayout(draft: LayoutDraft, templateId: string): LayoutDraft {
  const next = { ...draft, templateId }; const count = layoutTemplate(next).frames.length;
  const empty = draft.slots.findIndex((slot,index)=>index<count&&!slot);
  return { ...next, selected: empty < 0 ? Math.min(draft.selected,count-1) : empty };
}
export function putLayoutPhoto(draft: LayoutDraft, index: number, photo: PhotoAsset): LayoutDraft {
  const count = layoutTemplate(draft).frames.length;
  if (!Number.isInteger(index) || index<0 || index>=count) throw new Error('Geçersiz karo.');
  const slots = [...draft.slots]; slots[index] = { photo, transform: centeredTransform() };
  const empty = slots.findIndex((slot,i)=>i<count&&!slot);
  return { ...draft, slots, selected: empty<0 ? index : empty };
}
export function finishLayout(draft: LayoutDraft) {
  const count = layoutTemplate(draft).frames.length, visible = draft.slots.slice(0,count);
  if (visible.length!==count || visible.some(slot=>!slot)) throw new Error('Önce tüm karolara fotoğraf ekle.');
  const slots = visible as LayoutSlot[];
  const collage = makeCollage(slots.map(slot=>slot.photo),draft.templateId);
  return { ...collage, cells: collage.cells.map((cell,i)=>({ ...cell, transform: slots[i].transform })) };
}
