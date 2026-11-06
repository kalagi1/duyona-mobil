import type { Audience } from './contracts';
import type { PublishedStory } from '../viewer/model';
import { STORY_LIFETIME_MS } from '../config';
export type Capabilities = { ownerId: number; maxBytes: number; video: boolean; audiences: Audience[]; closeFriendsCount: number; publicLabel: string; layerAnimations?: boolean; widgets?: boolean; chains?: boolean; captions?: boolean; interactions?: boolean; textMentions?: boolean; audienceUpdate?: boolean; resharing?: boolean };
export function capabilities(value: any): Capabilities {
  if (value?.protocol_version !== 1 || !Number.isSafeInteger(value.owner_id) || value.owner_id <= 0 || !Number.isSafeInteger(value.max_bytes) || value.max_bytes <= 0 || !Array.isArray(value.image_mimes) || !value.image_mimes.includes('image/jpeg') || !Array.isArray(value.audiences) || typeof value.video_supported !== 'boolean') throw new Error('Sunucunun güvenli Story paylaşım protokolü doğrulanamadı.');
  const audiences = value.audiences.map((a: any) => a.value).filter((a: string): a is Audience => a === 'public' || a === 'close_friends');
  if (!audiences.includes('public')) throw new Error('Sunucu Story paylaşımını desteklemiyor.');
  return { layerAnimations: value.layer_animations_version === 1, resharing: value.resharing_version === 1, chains: value.chains_version === 1, captions: value.captions_version === 1, widgets: value.widgets_version === 1, textMentions: value.text_mentions_version === 1, interactions: value.interactions_version === 1, audienceUpdate: value.audience_update === true, ownerId: value.owner_id, maxBytes: Math.min(value.max_bytes, 30 * 1024 * 1024), video: value.video_supported, audiences, closeFriendsCount: Number(value.close_friends_count) || 0, publicLabel: value.audiences.find((a: any) => a.value === 'public')?.label === 'Takipçiler' ? 'Takipçiler' : 'Herkes' };
}
export function publishedStory(value: any, ownerId: number, apiBase: string): PublishedStory {
  const created = Date.parse(value?.created_at), expires = Date.parse(value?.expires_at);
  if (!Number.isSafeInteger(value?.id) || value.id <= 0 || Number(value.user_id) !== ownerId || !['image', 'video'].includes(value.media_type) || !Number.isFinite(created) || !Number.isFinite(expires) || expires <= created || Math.abs(expires - created - STORY_LIFETIME_MS) > 1000) throw new Error('Sunucunun Story kimliği veya 24 saat süresi doğrulanamadı.');
  return { id: String(value.id), authorId: String(ownerId), mediaUrl: `${apiBase}/stories/${value.id}/media`, kind: value.media_type === 'video' ? 'video' : 'photo', createdAtMs: created, expiresAtMs: expires, likedByMe: false };
}
export function receipt(value: any, ownerId: number, requestId: string, audience: Audience, apiBase: string): PublishedStory {
  if (value?.status !== 'published' || Number(value.owner_id) !== ownerId || value.client_publish_id !== requestId || value.story_id !== value.story?.id || (value.publication_audience ?? value.story?.audience) !== audience) throw new Error('Yayın onayı istekle eşleşmiyor. Yeni paylaşım oluşturulmadı; yeniden kontrol et.');
  return publishedStory(value.story, ownerId, apiBase);
}
export function uploadReceipt(value: any, ownerId: number, uploadKey: string, mime: string, bytes: number): number {
  if (!Number.isSafeInteger(value?.id) || value.id <= 0 || Number(value.owner_id) !== ownerId || value.client_upload_id !== uploadKey || value.mime !== mime || Number(value.size) !== bytes) throw new Error('Sunucudaki yükleme bu dosyayla eşleşmiyor.');
  return value.id;
}
