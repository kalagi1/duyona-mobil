import apiClient from '../../../app/src/lib/apiClient';
export type StoryControls = { user_id: number; muted: boolean; hidden: boolean; hide_from: boolean; replies_disabled: boolean };
function controls(value: any, id: number): StoryControls {
  if (value?.user_id !== id || !['muted','hidden','hide_from','replies_disabled'].every(key=>typeof value[key]==='boolean')) throw new Error('Story tercihi doğrulanamadı.');
  return value;
}
export async function getStoryControls(id: number, signal?: AbortSignal) { return controls((await apiClient.get(`/users/${id}/story-controls`, { signal })).data,id); }
export async function setStoryControls(id: number, patch: Partial<Omit<StoryControls,'user_id'>>) { return controls((await apiClient.put(`/users/${id}/story-controls`,patch)).data,id); }

export async function setResharePermission(id: number, allowed: boolean) {
  const { data } = await apiClient.patch(`/stories/${id}/reshare-permission`, { resharing_allowed: allowed });
  if (data?.resharing_allowed !== allowed) throw new Error('Paylaşım izni doğrulanamadı.');
}

export async function getReshareTarget(id: number): Promise<{ kind: 'post'; id: number } | { kind: 'story'; id: number; userId: number }> {
  const { data } = await apiClient.get(`/stories/${id}/reshare-source`);
  if (Number.isSafeInteger(data?.id) && data.id > 0 && (data.kind === 'post' || (data.kind === 'story' && Number.isSafeInteger(data.userId) && data.userId > 0))) return data;
  throw new Error('Hikâye kaynağı artık kullanılamıyor.');
}

export async function blockStoryAuthor(id: number) {
  const { data } = await apiClient.post(`/users/${id}/block`);
  if (data?.status !== 'blocked') throw new Error('Engelleme doğrulanamadı.');
}
