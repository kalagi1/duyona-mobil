import apiClient from '../../../app/src/lib/apiClient';
import type { FeedGroup } from './feed';
export function withoutStory(groups: FeedGroup[] | undefined, id: number): FeedGroup[] | undefined {
  return groups?.map(group => ({ ...group, items: group.items.filter(item => item.id !== id) })).filter(group => group.items.length);
}
export async function deleteStory(ownerId: number, authorId: number, id: number) {
  if (ownerId !== authorId) throw new Error('Yalnız kendi hikâyeni silebilirsin.');
  // Confirm the current session independently of the screen's cached profile.
  const { data: profile } = await apiClient.get('/profile');
  if (Number(profile?.id) !== ownerId) throw new Error('Hesap değişti. İşlem durduruldu.');
  try {
    const { data } = await apiClient.delete(`/stories/${id}`);
    if (data?.status !== 'deleted') throw new Error('Silme sunucu tarafından doğrulanamadı.');
  } catch (error: any) {
    // Lost DELETE response: confirm route-model absence, not just expiry or removal from the feed.
    if (error?.response?.status && error.response.status !== 404) throw error;
    try { await apiClient.head(`/stories/${id}/media`); }
    catch (lookup: any) { if (lookup?.response?.status === 404) return; throw error; }
    throw error;
  }
}
export async function reportStory(id: number, reason: string) {
  const { data } = await apiClient.post(`/stories/${id}/report`, { reason });
  if (data?.status !== 'ok') throw new Error('Şikâyet kaydı doğrulanamadı.');
}
export async function setStoryAudience(id: number, audience: 'public' | 'close_friends') {
  const { data } = await apiClient.patch(`/stories/${id}/audience`, { audience });
  if (data?.story_id !== id || data?.audience !== audience) throw new Error('Paylaşım ayarı doğrulanamadı.');
}
