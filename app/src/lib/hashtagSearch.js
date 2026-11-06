export function normalizeHashtag(value) {
  return String(Array.isArray(value) ? value[0] : value || '')
    .trim().replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '');
}

export function hashtagSearchRoute(value) {
  return { pathname: '/discover/search', params: { hashtag: normalizeHashtag(value) } };
}

export async function fetchHashtagSuggestions(client, query, signal) {
  const { data } = await client.get('/hashtags', { params: { q: normalizeHashtag(query), limit: 20 }, signal });
  if (!Array.isArray(data?.items)) throw new Error('Invalid hashtag response');
  const key = value => normalizeHashtag(value).toLocaleLowerCase('tr-TR');
  const needle = key(query);
  const seen = new Set();
  return data.items.flatMap(item => {
    const tag = normalizeHashtag(item?.tag);
    const normalized = key(tag);
    if (!tag || !normalized.includes(needle) || seen.has(normalized)) return [];
    seen.add(normalized);
    return [{ tag, posts_count: Math.max(0, Number(item.posts_count) || 0) }];
  });
}
