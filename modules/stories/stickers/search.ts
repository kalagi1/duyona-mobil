import apiClient from '../../../app/src/lib/apiClient';
import { giphyMediaUrl } from './gif';
import type { StickerContent } from '../editor/model';
import { avatarFields, type StoryUserIdentity } from '../core/user';
export type SearchItem = { id: string; label: string; subtitle?: string; user?: StoryUserIdentity; content?: StickerContent; gif?: { id: string; uri: string; width: number; height: number } };
export const gifConfigured = () => !!process.env.EXPO_PUBLIC_GIPHY_API_KEY?.trim();
async function json(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(response.status === 429 ? 'Arama sınırına ulaşıldı. Biraz sonra tekrar dene.' : 'Arama servisine ulaşılamadı.');
  return response.json();
}
export async function searchStickers(kind: 'gif' | 'mention' | 'location', query: string, signal: AbortSignal, offset = 0): Promise<{ items: SearchItem[]; more: boolean }> {
  if (kind === 'gif') {
    const key = process.env.EXPO_PUBLIC_GIPHY_API_KEY?.trim();
    if (!key) throw new Error('GIF araması henüz yapılandırılmadı.');
    const params = new URLSearchParams({ api_key: key, limit: '24', offset: String(offset), rating: 'g', lang: 'tr' });
    if (query.trim()) params.set('q', query.trim().slice(0, 50));
    const body = await json(`https://api.giphy.com/v1/stickers/${query.trim() ? 'search' : 'trending'}?${params}`, signal);
    if (!Array.isArray(body.data) || body.meta?.status !== 200) throw new Error('GIF yanıtı alınamadı.');
    const items: SearchItem[] = body.data.flatMap((value: { id?: string; title?: string; images?: Record<string, { url?: string; width?: string; height?: string; size?: string }> }) => {
      const image = value.images?.fixed_height;
      if (!value.id || !image?.url || !(Number(image.width) > 0) || !(Number(image.height) > 0) || Number(image.size) > 20000000) return [];
      try { return [{ id: value.id, label: value.title || 'GIF', gif: { id: value.id, uri: giphyMediaUrl(image.url), width: Number(image.width), height: Number(image.height) } }]; } catch { return []; }
    });
    return { items, more: offset + 24 < (body.pagination?.total_count || 0) && body.data.length > 0 };
  }
  if (query.trim().length < 2) return { items: [], more: false };
  if (kind === 'mention') {
    const { data } = await apiClient.get('/users/search', { params: { q: query.trim() }, signal });
    const raw = Array.isArray(data) ? data : data?.data?.data || data?.data || data?.users || data?.items || data?.results || [];
    if (!Array.isArray(raw)) throw new Error('Kullanıcılar alınamadı.');
    const items: SearchItem[] = raw.flatMap((entry: StoryUserIdentity & { user?: StoryUserIdentity }) => {
      const u = entry.user || entry, label = u.username || u.name;
      return u.id && label ? [{ id: String(u.id), label, subtitle: u.name || undefined, user:{id:String(u.id),name:u.name||label,username:u.username,...avatarFields(u)}, content: { kind: 'mention' as const, userId: String(u.id), label } }] : [];
    });
    return { items: items.filter((v, i) => items.findIndex(item => item.id === v.id) === i), more: false };
  }
  const body = await json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=20&language=tr&format=json`, signal);
  if (body.error) throw new Error('Konum araması yapılamadı.');
  return { items: (body.results || []).flatMap((p: { id: number; name: string; latitude: number; longitude: number; admin1?: string; country?: string }) => p.id && p.name && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) ? [{ id: String(p.id), label: p.name, subtitle: [p.admin1, p.country].filter(Boolean).join(', '), content: { kind: 'location' as const, placeId: `geonames:${p.id}`, label: p.name, latitude: p.latitude, longitude: p.longitude } }] : []), more: false };
}
