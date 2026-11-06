import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../../../app/src/lib/apiClient';
import { API_CONFIG } from '../../../app/src/config/api';
import { sendMessage } from '../../../app/src/services/directMessages';
import { activeItem, type StoryItem, type StoryUser } from './feed';
export async function mediaSource(id: number, kind: 'media' | 'cover' = 'media', scope?: 'archive') {
  const token = (await AsyncStorage.getItem('access_token')) || (await AsyncStorage.getItem('token'));
  if (!token) throw new Error('Yeniden giriş yap.');
  // Never forward credentials to a media_path supplied by a feed response.
  return { uri: `${API_CONFIG.BASE_URL}/stories/${scope === 'archive' ? 'archive/' : ''}${id}/${kind}`, headers: { Authorization: `Bearer ${token}` }, useCaching: false };
}
export async function markSeen(id: number) {
  const { data } = await apiClient.post(`/stories/${id}/seen`);
  if (data?.status !== 'ok') throw new Error('Görüntüleme kaydedilemedi.');
}
export async function toggleLike(id: number): Promise<boolean> {
  // Toggle is not idempotent: never automatically repeat an ambiguous POST.
  const { data } = await apiClient.post(`/stories/${id}/like`);
  if (typeof data?.liked !== 'boolean') throw new Error('Beğeni doğrulanamadı.');
  return data.liked;
}
export type Viewer = { id: number; liked: boolean; user: StoryUser | null };
export async function getViewers(id: number, signal?: AbortSignal): Promise<Viewer[]> {
  const { data } = await apiClient.get(`/stories/${id}/viewers`, { signal });
  if (data?.story_id !== id || !Array.isArray(data.data)) throw new Error('Görüntüleyenler okunamadı.');
  return data.data;
}
export function replyText(story: StoryItem, text: string) {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 1500) throw new Error('Yanıt 1–1500 karakter olmalı.');
  // The deployed DM API has no rich Story-reference field. Keep honest text
  // context inside a real direct message; never route to Story comments.
  return `Hikâyene yanıt · #${story.id}\n${trimmed}`;
}
export async function sendStoryReply(ownerId: number, user: StoryUser, story: StoryItem, text: string, serverOffsetMs: number, clientMessageId?: string) {
  if (ownerId === user.id || !activeItem(story, Date.now() + serverOffsetMs)) throw new Error('Bu hikâyeye yanıt gönderilemiyor.');
  const message = replyText(story, text);
  // Recheck visibility before creating a conversation. Authorization is server-owned.
  const { data: feed } = await apiClient.get('/stories');
  if (!Array.isArray(feed) || !feed.some((g: any) => g.user?.id === user.id && g.items?.some((i: any) => i.id === story.id))) throw new Error('Hikâye artık görüntülenemiyor.');
  // Use only the actual messaging endpoint, without local-conversation fallbacks.
  const { data: conversation } = await apiClient.post('/messages/conversations', { target_user_id: user.id });
  const target = conversation?.participant || conversation?.target_user || conversation?.user;
  if (!Number.isSafeInteger(conversation?.id) || conversation.id <= 0 || conversation.is_group || Number(target?.id) !== user.id) throw new Error('Mesaj alıcısı doğrulanamadı.');
  const { data: capabilities } = await apiClient.get('/stories/publishing-capabilities');
  if (capabilities?.dm_story_reply_version !== 1) throw new Error('Güvenli Story yanıtı için sunucunun güncellenmesi gerekli.');
  const replyId = clientMessageId ?? `story-${story.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(replyId)) throw new Error('Yanıt kimliği geçersiz.');
  const sent = await sendMessage({ storyId: story.id, clientMessageId: replyId, conversationId: String(conversation.id), text: message, myUserId: String(ownerId), targetUserId: String(user.id), targetName: user.name, targetAvatar: user.avatar_url || '' });
  if (!sent || !/^\d+$/.test(sent.id)) throw new Error('Mesaj gönderimi doğrulanamadı.');
  return sent;
}
