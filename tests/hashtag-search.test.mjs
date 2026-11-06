import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchHashtagSuggestions, hashtagSearchRoute, normalizeHashtag } from '../app/src/lib/hashtagSearch.js';

test('bare hash loads popular tags from the catalog rather than the post feed', async () => {
 const calls = [];
 const client = { get: async (...args) => { calls.push(args); return { data: { items: [{ tag: 'kaygı', posts_count: 8 }, { tag: 'umut', posts_count: 3 }] } }; } };
 const results = await fetchHashtagSuggestions(client, '#');
 assert.equal(calls[0][0], '/hashtags');
 assert.equal(calls[0][1].params.q, '');
 assert.deepEqual(results.map(item => item.tag), ['kaygı', 'umut']);
});
test('partial words filter suggestions with Turkish casing and deduplicate tags', async () => {
 const client = { get: async () => ({ data: { items: [{ tag: '#İYİLİK', posts_count: 8 }, { tag: 'iyilik', posts_count: 8 }, { tag: 'umut', posts_count: 3 }] } }) };
 assert.deepEqual(await fetchHashtagSuggestions(client, '#iyi'), [{ tag: 'İYİLİK', posts_count: 8 }]);
});
test('missing tags are empty while server failures and invalid responses reject', async () => {
 assert.deepEqual(await fetchHashtagSuggestions({ get: async () => ({ data: { items: [] } }) }, 'olmayan'), []);
 await assert.rejects(fetchHashtagSuggestions({ get: async () => { throw new Error('HTTP 500'); } }, '#'), /500/);
 await assert.rejects(fetchHashtagSuggestions({ get: async () => ({ data: {} }) }, '#'), /Invalid/);
});
test('suggestion selection routes to the existing hashtag feed', () => {
 assert.deepEqual(hashtagSearchRoute('#kaygı'), { pathname: '/discover/search', params: { hashtag: 'kaygı' } });
 assert.equal(normalizeHashtag(['#İyilik']), 'İyilik');
});
