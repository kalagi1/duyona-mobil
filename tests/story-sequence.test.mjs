import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryDocument } from '../modules/stories/core/document.js';
import { toggleStorySelection, collectDraftSequence, mergeCurrentDocument, moveStoryDocument, publishStorySequence } from '../modules/stories/core/sequence.js';
import { createDraftRepository } from '../modules/stories/storage/createDraftRepository.js';
const photo = name => ({ ...createStoryDocument({ uri: `file:///cache/${name}.jpg`, type: 'image' }), id: name });
test('switching and reordering preserves the current edit and does not mutate other documents', () => {
  const a = photo('a'), b = photo('b'), c = photo('c');
  const edited = { ...b, layers: [{ id: 'text', text: 'Anım' }] };
  const sequence = mergeCurrentDocument([a, b, c], edited);
  assert.equal(sequence[1], edited); assert.equal(b.layers.length, 0);
  assert.deepEqual(moveStoryDocument(sequence, 'b', -1).map(d => d.id), ['b', 'a', 'c']);
  assert.deepEqual(moveStoryDocument(sequence, 'a', -1), sequence);
  assert.equal(moveStoryDocument(sequence, 'missing', 1), sequence);
});
test('a failed batch stops at the failed item and retries only unconfirmed stories in order', async () => {
  const documents = [photo('a'), photo('b'), photo('c')], confirmed = new Set(), calls = [];
  await assert.rejects(publishStorySequence({ documents, confirmed, upload: async d => { calls.push(d.id); if (d.id === 'b') throw Error('offline'); return { id: 1 }; }, onConfirmed: async () => {} }));
  assert.deepEqual(calls, ['a', 'b']); assert.deepEqual([...confirmed], ['a']);
  await publishStorySequence({ documents, confirmed, upload: async d => calls.push(d.id), onConfirmed: async () => {} });
  assert.deepEqual(calls, ['a', 'b', 'b', 'c']);
});
test('server confirmation is retained even if persisting it fails', async () => {
  const confirmed = new Set();
  await assert.rejects(publishStorySequence({ documents: [photo('a')], confirmed, upload: async () => ({ id: 4 }), onConfirmed: async () => { throw Error('storage full'); } }));
  assert.ok(confirmed.has('a'));
});
function store() {
  let value = null;
  const files = { makeDirectoryAsync: async () => {}, getInfoAsync: async uri => ({ exists: uri !== 'missing' }), copyAsync: async () => {}, deleteAsync: async () => {} };
  const repo = createDraftRepository({ storage: { getItem: async () => value, setItem: async (_, v) => { value = v; } }, files, root: 'file:///drafts/' });
  return repo;
}
test('sequence drafts restore order and updates replace only their own sequence', async () => {
  const repo = store();
  await repo.save(photo('unrelated'));
  await repo.saveSequence([photo('a'), photo('b')], 'sequence-one');
  await repo.saveSequence([photo('b'), photo('a'), photo('c')], 'sequence-one');
  const items = await repo.list();
  assert.equal(items.length, 4);
  assert.deepEqual(collectDraftSequence(items, items.find(d => d.id === 'a')).map(d => d.id), ['b', 'a', 'c']);
  await repo.save(items.find(d => d.id === 'b'));
  assert.equal((await repo.list()).length, 4, 'single-item saves cannot erase sibling drafts');
  await repo.removeSequence('sequence-one');
  assert.deepEqual((await repo.list()).map(d => d.id), ['unrelated']);
});
test('a failed media copy does not partially replace an existing sequence', async () => {
  const repo = store();
  await repo.saveSequence([photo('a')], 'seq');
  await assert.rejects(repo.saveSequence([photo('b'), { ...photo('c'), media: { uri: 'missing' } }], 'seq'));
  assert.deepEqual((await repo.list()).map(d => d.id), ['a']);
});

test('multi-select preserves tap order, removes a selection and enforces available capacity', () => {
  let selection = toggleStorySelection([], { id: 'b' }, 2);
  selection = toggleStorySelection(selection, { id: 'a' }, 2);
  assert.deepEqual(selection.map(item => item.id), ['b', 'a']);
  assert.equal(toggleStorySelection(selection, { id: 'c' }, 2), selection);
  selection = toggleStorySelection(selection, { id: 'b' }, 2);
  assert.deepEqual(selection.map(item => item.id), ['a']);
  assert.equal(toggleStorySelection([], { id: 'a' }, 0).length, 0);
});
