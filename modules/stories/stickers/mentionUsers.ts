import apiClient from '../../../app/src/lib/apiClient';
import { resolveMediaUrl } from '../../../app/src/lib/mediaUrl';
import { validUsername } from '../editor/mentions';
export type MentionUser = { id: string; username: string; name: string; avatar: string | null };
export async function searchMentionUsers(query: string, signal: AbortSignal): Promise<MentionUser[]> {
  const q = query.trim().replace(/^@+/, '').slice(0, 50);
  if (!q) return [];
  const { data } = await apiClient.get('/users/search', { params: { q }, signal, timeout: 10000 });
  const rows = Array.isArray(data) ? data : data?.items || data?.data?.data || data?.data || [];
  if (!Array.isArray(rows)) throw new Error('Kullanıcılar alınamadı.');
  const seen = new Set<string>();
  return rows.flatMap(entry => {
    const user = entry?.user || entry, id = String(user?.id || ''), username = String(user?.username || '').replace(/^@+/, '');
    if (!/^[1-9]\d{0,14}$/.test(id) || !validUsername(username) || seen.has(id)) return [];
    seen.add(id);
    return [{ id, username, name: String(user.name || user.full_name || username), avatar: resolveMediaUrl(user.profile_image || user.avatar_url) }];
  }).slice(0, 20);
}
