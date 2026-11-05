import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryDocument, createEditorState, storyEditorReducer, validateStoryDocument } from '../modules/stories/core/document.js';
import { encodeStoryCaption, readStoryComposition } from '../modules/stories/core/publish.js';
import { createDraftRepository } from '../modules/stories/storage/createDraftRepository.js';

test('undo/redo restores media transforms and layers without mutating earlier snapshots', () => {
  const initial = createStoryDocument({ uri: 'file:///photo.jpg', type: 'image' });
  let state = createEditorState(initial);
  state = storyEditorReducer(state, { type: 'media', patch: { transform: { x: 100, y: 200, scale: 2, rotation: 0.5 } } });
  state = storyEditorReducer(state, { type: 'add-layer', layer: { id: 'text-1', type: 'text', text: 'Duyona', x: 150, y: 350 } });
  const edited = state.document;
  state = storyEditorReducer(state, { type: 'undo' });
  assert.equal(state.document.layers.length, 0);
  assert.equal(state.document.media.transform.scale, 2);
  state = storyEditorReducer(state, { type: 'redo' });
  assert.deepEqual(state.document, edited);
  assert.equal(initial.layers.length, 0);
  assert.equal(initial.media.transform.scale, 1);
  state = storyEditorReducer(state, { type: 'undo' });
  state = storyEditorReducer(state, { type: 'patch', patch: { audience: 'close_friends' } });
  assert.equal(state.future.length, 0);
});
test('video metadata roundtrips without losing typography or rotation; baked images do not duplicate text', () => {
  const doc = createStoryDocument({ uri: 'file:///video.mp4', type: 'video' });
  doc.media.muted = true;
  doc.layers.push({ id: 'a', type: 'text', text: 'İyi ki buradayız 🌿', fontFamily: 'TanPearl', rotation: 0.4, x: 100, y: 250 });
  const value = readStoryComposition(encodeStoryCaption(doc));
  assert.deepEqual(value.layers, doc.layers);
  assert.equal(value.muted, true);
  assert.equal(readStoryComposition(encodeStoryCaption(doc, true)).layers.length, 0);
  assert.equal(readStoryComposition('old caption'), null);
  assert.equal(readStoryComposition('__DUYONA_STORY_V2__=%bad'), null);
  assert.throws(() => validateStoryDocument({ ...doc, audience: 'everyone_else' }));
});
function repository() {
  const values = new Map(); const copies = []; const deletes = [];
  const storage = { getItem: async key => values.get(key), setItem: async (key, value) => values.set(key, value) };
  const files = { makeDirectoryAsync: async () => {}, getInfoAsync: async uri => ({ exists: uri !== 'missing' }), copyAsync: async paths => copies.push(paths), deleteAsync: async path => deletes.push(path) };
  return { repo: createDraftRepository({ storage, files, root: 'file:///documents/stories/' }), values, copies, deletes };
}
test('concurrent draft writes preserve both documents and copy media into permanent app storage', async () => {
  const { repo, copies } = repository();
  const first = createStoryDocument({ uri: 'file:///cache/one.jpg' });
  const second = createStoryDocument({ uri: 'file:///cache/two.mp4', type: 'video' });
  first.media.transform = { x: 20, y: 30, scale: 1.5, rotation: 1 };
  await Promise.all([repo.save(first), repo.save(second)]);
  const items = await repo.list();
  assert.equal(items.length, 2); assert.equal(copies.length, 2);
  assert.ok(items.every(item => item.media.uri.startsWith('file:///documents/stories/')));
  assert.deepEqual(items.find(item => item.id === first.id).media.transform, first.media.transform);
});
test('failed save does not erase existing drafts and removal only touches owned files', async () => {
  const { repo, deletes } = repository();
  const doc = createStoryDocument({ uri: 'file:///gallery/a.jpg' });
  await repo.save(doc);
  await assert.rejects(repo.save(createStoryDocument({ uri: 'missing' })));
  assert.equal((await repo.list()).length, 1);
  await repo.remove(doc.id);
  assert.deepEqual(deletes, [`file:///documents/stories/${doc.id}/`]);
  assert.equal((await repo.list()).length, 0);
});
test('corrupt storage fails visibly instead of silently overwriting user drafts', async () => {
  const { repo, values } = repository();
  values.set('@duyona_story_documents_v2', '{broken');
  await assert.rejects(repo.save(createStoryDocument({ uri: 'file:///a.jpg' })));
  assert.equal(values.get('@duyona_story_documents_v2'), '{broken');
});
