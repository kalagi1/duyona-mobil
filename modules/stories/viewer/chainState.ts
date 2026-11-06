import { avatarFields, type AvatarFields } from '../core/user';
export type ChainPage = { prompt: string; join_label?: string; join_status?: 'available' | 'owner' | 'joined'; can_join: boolean; next_cursor: number | null; participants: ({ story_id: number; user_id: number; name: string } & AvatarFields)[] };
export function parseChainPage(data: any): ChainPage {
  if (!data || typeof data.prompt !== 'string' || !data.prompt.trim() || data.prompt.length > 80 || typeof data.can_join !== 'boolean' || !Array.isArray(data.participants) || data.participants.length > 30) throw Error('Zincir bilgisi doğrulanamadı.');
  if (data.join_label !== undefined && data.join_label !== data.prompt) throw Error('Zincir konusu eşleşmiyor.');
  if (data.join_status !== undefined && (!['available', 'owner', 'joined'].includes(data.join_status) || (data.join_status === 'available') !== data.can_join)) throw Error('Zincir katılım durumu geçersiz.');
  if (data.participants.some((row: any, i: number) => !Number.isSafeInteger(row?.story_id) || row.story_id <= 0 || !Number.isSafeInteger(row.user_id) || row.user_id <= 0 || typeof row.name !== 'string' || row.name.length > 160 || i > 0 && row.story_id <= data.participants[i - 1].story_id)) throw Error('Zincir katılımcıları geçersiz.');
  if (data.next_cursor !== null && (!Number.isSafeInteger(data.next_cursor) || data.next_cursor <= 0 || data.next_cursor !== data.participants.at(-1)?.story_id)) throw Error('Zincir sayfası geçersiz.');
  return { prompt: data.prompt, can_join: data.can_join, next_cursor: data.next_cursor, participants: data.participants.map((row: ChainPage['participants'][number]) => ({ story_id: row.story_id, user_id: row.user_id, name: row.name, ...avatarFields(row) })), ...(data.join_label === undefined ? {} : { join_label: data.join_label }), ...(data.join_status === undefined ? {} : { join_status: data.join_status }) };
}
export function chainJoinContent(page: ChainPage, sourceStoryId: number) {
  if (!Number.isSafeInteger(sourceStoryId) || sourceStoryId <= 0 || !page.can_join) throw Error('Bu zincire şu anda katılamıyorsun. Daha önce katılmış veya erişimini kaybetmiş olabilirsin.');
  // Older servers require the legacy label; current servers verify the root prompt.
  return { kind: 'chain' as const, label: page.join_label ?? 'Sen de Ekle', sourceStoryId };
}
