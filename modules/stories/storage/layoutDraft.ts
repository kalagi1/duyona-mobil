import * as FileSystem from 'expo-file-system/legacy';
import { validateMedia, type PhotoAsset } from '../core/media';
import { emptyLayout, layoutTemplate, putLayoutPhoto, type LayoutDraft } from '../collage/draft';
const root = (ownerId?: number) => {
  if (ownerId !== undefined && (!Number.isSafeInteger(ownerId) || ownerId <= 0)) throw new Error('Layout için hesabını yükle.');
  if(!FileSystem.documentDirectory)throw new Error('Cihaz depolama alanına erişilemiyor.');
  return `${FileSystem.documentDirectory}duyona-stories-v1/layout/${ownerId === undefined ? '' : `${ownerId}/`}`;
};
let pending: Promise<unknown> = Promise.resolve();
export async function readLayoutDraft(ownerId?: number): Promise<LayoutDraft> {
  await pending.catch(()=>{});
  return read(ownerId);
}
async function read(ownerId?: number): Promise<LayoutDraft> {
  const file = root(ownerId)+'draft.json';
  if (!(await FileSystem.getInfoAsync(file)).exists) return emptyLayout();
  const value: LayoutDraft = JSON.parse(await FileSystem.readAsStringAsync(file));
  const count = layoutTemplate(value).frames.length;
  if (value.slots.length!==6 || !Number.isInteger(value.selected) || value.selected<0 || value.selected>=count) throw new Error('Layout taslağı açılamadı.');
  return { ...value, slots: value.slots.map(slot=>{
    if (!slot) return null;
    const name = slot.photo.uri.split('/').at(-1);
    if (!name || !/^[a-z0-9-]+\.jpg$/.test(name)) throw new Error('Geçersiz Layout dosyası.');
    const photo = { ...slot.photo, uri: root(ownerId)+name }; validateMedia(photo);
    if(photo.kind!=='photo'||![slot.transform.x,slot.transform.y,slot.transform.scale,slot.transform.rotation].every(Number.isFinite)||slot.transform.scale<=0)throw new Error('Geçersiz Layout fotoğrafı.');
    return { ...slot, photo };
  }) };
}
export function updateLayoutDraft(update: (draft: LayoutDraft)=>LayoutDraft | Promise<LayoutDraft>, ownerId?: number): Promise<LayoutDraft> {
  const job = pending.catch(()=>{}).then(async()=>{
    const next = await update(await read(ownerId)); layoutTemplate(next);
    await FileSystem.makeDirectoryAsync(root(ownerId),{ intermediates:true });
    await FileSystem.writeAsStringAsync(root(ownerId)+'draft.json',JSON.stringify(next));
    return next;
  }); pending = job; return job;
}
export function addLayoutPhoto(index: number, photo: PhotoAsset, ownerId?: number): Promise<LayoutDraft> {
  validateMedia(photo);
  if(photo.kind!=='photo')throw new Error('Layout için fotoğraf seç.');
  return updateLayoutDraft(async draft=>{
    await FileSystem.makeDirectoryAsync(root(ownerId),{ intermediates:true });
    const id = `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,9)}`;
    const uri = `${root(ownerId)}${id}.jpg`;
    await FileSystem.copyAsync({from:photo.uri,to:uri});
    const info=await FileSystem.getInfoAsync(uri);
    if(!info.exists||info.isDirectory||!info.size)throw new Error('Fotoğraf kaydedilemedi. Yeniden dene.');
    return putLayoutPhoto(draft,index,{...photo,id,uri});
  }, ownerId);
}
