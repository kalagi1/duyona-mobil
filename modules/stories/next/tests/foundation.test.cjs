const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadNext, root, media, document, success } = require('./runtime.cjs');
const { assertStoryDocument, storyDocumentIssues, createStoryDocument } = loadNext('core/document.ts');
const { composerReducer: reduce, initialComposerState } = loadNext('core/composerMachine.ts');
const enterEditor = doc => reduce(reduce(initialComposerState(), { type: 'MEDIA_READY', document: doc }), { type: 'EDIT_PREVIEW' });

test('photo and video share normalized scene geometry and roundtrip without migration', () => {
  for (const kind of ['image', 'video']) {
    const doc = document('doc', kind);
    assert.doesNotThrow(() => assertStoryDocument(JSON.parse(JSON.stringify(doc))));
    assert.equal(doc.scene.aspectRatio, 9 / 16); assert.deepEqual(doc.media.transform, { x: .5, y: .5, scale: 1, rotation: 0 });
  }
  const input = media(), doc = createStoryDocument('safe', input);
  input.transform.x = 0; input.trim.end = .5;
  assert.equal(doc.media.transform.x, .5); assert.equal(doc.media.trim.end, 1);
});
test('unknown versions, nonfinite geometry, invalid time and duplicate elements fail closed', () => {
  const doc = document(), element = { id: 'text', kind: 'text', text: 'Merhaba', font: 'system', color: '#FFFFFF', width: .5, height: .1, transform: { x: .5, y: .5, scale: 1, rotation: 0 }, time: { start: 0, end: 1 } };
  assert.doesNotThrow(() => assertStoryDocument({ ...doc, scene: { ...doc.scene, elements: [element] } }));
  for (const bad of [null, { ...doc, version: 2 }, { ...doc, version: 0 }, { ...doc, schema: 'legacy' }, { ...doc, audience: 'everyone' }, { ...doc, media: { ...doc.media, width: NaN } }, { ...doc, media: { ...doc.media, trim: { start: .8, end: .2 } } }, { ...doc, scene: { ...doc.scene, elements: [element, element] } }, { ...doc, media: { ...doc.media, transform: { ...doc.media.transform, x: 1080 } } }]) {
    assert.throws(() => assertStoryDocument(bad));
  }
  assert.ok(storyDocumentIssues({ ...doc, version: 99 }).includes('version'));
});
test('gallery/capture preview, editor, back, cancel and confirmation are explicit', () => {
  let s = initialComposerState();
  s = reduce(s, { type: 'OPEN_GALLERY' }); assert.equal(s.phase, 'GALLERY');
  s = reduce(s, { type: 'MEDIA_READY', document: document() }); assert.equal(s.phase, 'PREVIEW');
  s = reduce(s, { type: 'BACK' }); assert.equal(s.phase, 'GALLERY'); assert.equal(s.preview, null);
  s = reduce(s, { type: 'OPEN_CAMERA' });
  s = reduce(s, { type: 'MEDIA_READY', document: document() });
  s = reduce(s, { type: 'EDIT_PREVIEW' }); assert.equal(s.phase, 'EDITOR');
  s = reduce(s, { type: 'BACK' }); assert.equal(s.phase, 'CAMERA'); assert.equal(s.documents.length, 1);
  s = reduce(s, { type: 'CANCEL' }); assert.equal(s.exitRequested, true);
  s = reduce(s, { type: 'KEEP_EDITING' }); assert.equal(s.finished, false);
  s = reduce(s, { type: 'CANCEL' }); s = reduce(s, { type: 'CONFIRM_EXIT' }); assert.equal(s.finished, true);
  assert.equal(reduce(s, { type: 'OPEN_GALLERY' }), s);
});
test('permission denial and missing media preserve documents; invalid transitions do nothing', () => {
  let s = initialComposerState();
  for (const type of ['EDIT_PREVIEW', 'START_EXPORT', 'SAVE_DRAFT', 'CONFIRM_EXIT']) assert.equal(reduce(s, { type }), s);
  s = reduce(s, { type: 'PROBLEM', issue: 'permission-denied' }); assert.equal(s.phase, 'CAMERA');
  s = reduce(s, { type: 'MEDIA_READY', document: { ...document(), media: null } }); assert.equal(s.issue, 'invalid-document');
  s = enterEditor(document()); s = reduce(s, { type: 'PROBLEM', issue: 'media-missing' });
  assert.equal(s.documents.length, 1); assert.equal(s.issue, 'media-missing');
});
test('busy requests are idempotent, background invalidates jobs and late results are rejected', () => {
  let s = enterEditor(document());
  s = reduce(s, { type: 'START_EXPORT' }); const operationId = s.operation.id;
  assert.equal(reduce(s, { type: 'START_EXPORT' }), s); assert.equal(reduce(s, { type: 'OPEN_GALLERY' }), s);
  s = reduce(s, { type: 'APP_STATE', active: false }); assert.equal(s.phase, 'EDITOR'); assert.equal(s.operation, null);
  assert.equal(reduce(s, { type: 'OPEN_GALLERY' }), s);
  s = reduce(s, { type: 'APP_STATE', active: true });
  assert.equal(reduce(s, { type: 'EXPORT_FINISHED', operationId, results: [success(document())] }), s);
  s = reduce(s, { type: 'START_EXPORT' }); assert.ok(s.operation.id > operationId);
  s = reduce(s, { type: 'BACK' }); assert.equal(s.operation, null); assert.equal(s.documents.length, 1);
});
test('partial, stale, duplicate and malformed exports cannot enter publish', () => {
  for (const results of [[], [{ ...success(document()), revision: 99 }], [success(document()), success(document())], [{ ...success(document()), artifact: { uri: '' } }]]) {
    let s = reduce(enterEditor(document()), { type: 'START_EXPORT' });
    s = reduce(s, { type: 'EXPORT_FINISHED', operationId: s.operation.id, results });
    assert.equal(s.phase, 'EDITOR'); assert.equal(s.issue, 'export-failed');
  }
  let s = reduce(enterEditor(document('video', 'video')), { type: 'START_EXPORT' });
  s = reduce(s, { type: 'EXPORT_FINISHED', operationId: s.operation.id, results: [success(document('video', 'video'))] });
  assert.equal(s.phase, 'PUBLISH'); assert.equal(reduce(s, { type: 'BACK' }).phase, 'EDITOR');
});
test('draft completion is correlated, and edits require a newer valid revision', () => {
  const doc = document(); let s = enterEditor(doc);
  assert.equal(reduce(s, { type: 'UPDATE_DOCUMENT', document: doc }).issue, 'invalid-document');
  s = reduce(s, { type: 'UPDATE_DOCUMENT', document: { ...doc, revision: 1, caption: 'Yeni' } });
  s = reduce(s, { type: 'SAVE_DRAFT' }); const id = s.operation.id;
  assert.equal(reduce(s, { type: 'DRAFT_FINISHED', operationId: id + 1, ok: true }), s);
  s = reduce(s, { type: 'DRAFT_FINISHED', operationId: id, ok: false }); assert.equal(s.issue, 'draft-failed');
});
test('compatibility only inspects old formats and never mutates them', () => {
  const { LEGACY_STORY_STORAGE, LEGACY_CAPTION_MARKERS: markers, inspectLegacyCaption, identifyLegacyDraft } = loadNext('compatibility/legacy.ts');
  assert.deepEqual(Object.values(LEGACY_STORY_STORAGE), ['@duyona_story_drafts', '@duyona_story_documents_v2', 'story-documents/']);
  for (const [key, marker] of Object.entries(markers)) {
    const payload = key === 'document' ? { v: 2, layers: [] } : { o: [], a: 'c' };
    const caption = 'Merhaba\n\n' + marker + encodeURIComponent(JSON.stringify(payload));
    const result = inspectLegacyCaption(caption); assert.equal(result.valid, true); assert.equal(result.caption, 'Merhaba'); assert.deepEqual(result.metadata, payload);
    assert.equal(inspectLegacyCaption(marker + '%bad').valid, false);
  }
  assert.equal(inspectLegacyCaption('Sade').format, 'plain');
  assert.equal(identifyLegacyDraft(Object.freeze({ version: 2, media: {}, layers: [] })), 'documents-v2');
  assert.equal(identifyLegacyDraft(Object.freeze({ assets: [] })), 'legacy');
  assert.equal(identifyLegacyDraft({ version: 99, assets: [] }), 'unsupported');
});
test('new module has no legacy/API/storage imports; native file access stays in media adapters', () => {
  const visit = directory => fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => item.isDirectory() ? item.name === 'tests' ? [] : visit(path.join(directory, item.name)) : [path.join(directory, item.name)]);
  for (const file of visit(root)) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const name = match[1];
      if (name.startsWith('.')) assert.ok(path.resolve(path.dirname(file), name).startsWith(root + path.sep), file);
      assert.ok(!/async-storage|apiClient|duyona-story-video/.test(name), `${file}: ${name}`);
      if (name.includes('file-system')) assert.ok(file.includes('/media/'), file);
      if (file.includes('/core/')) assert.ok(name.startsWith('./'), `${file}: ${name}`);
    }
  }
});
