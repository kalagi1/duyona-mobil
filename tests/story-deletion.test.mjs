import test from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient, isCancelledError } from '@tanstack/query-core';
import { createStoryDeletion, removeStoryFromGroups } from '../app/src/lib/storyDeletion.js';
const key = ['stories'];
const groups = [{ user_id: 10, items: [{ id: 1, seen: false }, { id: 2, seen: true }] }, { user: { id: 20 }, items: [{ id: 3 }] }];

test('deletion matches story IDs without depending on owner field shape', () => {
 const next = removeStoryFromGroups(groups, '1');
 assert.deepEqual(next[0].items, [{ id: 2, seen: true }]);
 assert.equal(next[0].seen_all, true);
 assert.equal(next[1], groups[1]);
 assert.equal(groups[0].items.length, 2);
 assert.equal(removeStoryFromGroups(next, 2).length, 1);
});
test('successful deletion updates cache and mounted screens immediately', async () => {
 const client = new QueryClient(); client.setQueryData(key, groups);
 const requests = [];
 const service = createStoryDeletion({ apiClient: { delete: async path => requests.push(path) }, queryClient: client, queryKey: key });
 let home = groups;
 const unsubscribe = service.subscribe(id => { home = removeStoryFromGroups(home, id); });
 await service.remove(1);
 assert.deepEqual(requests, ['/stories/1']);
 assert.deepEqual(home, client.getQueryData(key));
 assert.equal(home[0].items.length, 1);
 unsubscribe(); client.clear();
});
test('failed API deletion leaves story cache and UI unchanged', async () => {
 const client = new QueryClient(); client.setQueryData(key, groups);
 let notified = false;
 const service = createStoryDeletion({ apiClient: { delete: async () => { throw Error('offline'); } }, queryClient: client, queryKey: key });
 service.subscribe(() => { notified = true; });
 await assert.rejects(service.remove(1), /offline/);
 assert.deepEqual(client.getQueryData(key), groups);
 assert.equal(notified, false); client.clear();
});
test('an older in-flight list response cannot restore the deleted story', async () => {
 const client = new QueryClient(); client.setQueryData(key, groups);
 let resolve;
 const fetch = client.fetchQuery({ queryKey: key, queryFn: () => new Promise(done => { resolve = done; }), staleTime: 0 }).catch(error => error);
 const service = createStoryDeletion({ apiClient: { delete: async () => {} }, queryClient: client, queryKey: key });
 await service.remove(1);
 resolve(groups);
 const result = await fetch;
 // TanStack may resolve cancellation with its previous cached data.
 const visible = service.prune(isCancelledError(result) ? groups : result);
 assert.equal(visible[0].items.some(item => item.id === 1), false);
 assert.equal(client.getQueryData(key)[0].items.some(item => item.id === 1), false);
 client.clear();
});
