import api from '../../../app/src/lib/apiClient';
import { parseChainPage } from './chainState';
export async function getChainPage(storyId: number, signal?: AbortSignal, cursor = 0) {
  if (!Number.isSafeInteger(storyId) || storyId <= 0 || !Number.isSafeInteger(cursor) || cursor < 0) throw Error('Geçersiz zincir.');
  const { data } = await api.get(`/stories/${storyId}/chain`, { signal, timeout: 15000, params: { cursor } });
  return parseChainPage(data);
}
