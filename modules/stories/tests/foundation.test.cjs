const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const m = load();
const photo = id => ({ id: String(id), kind: 'photo', uri: `file:///${id}.jpg`, width: 1200, height: 1600 });
const video = { ...photo('video'), kind: 'video', durationMs: 2500, hasAudio: true };
const composition = asset => m.createComposition('composition', { kind: 'single', asset, transform: m.centeredTransform(), muted: false });
const file = () => ({ compositionId: 'composition', revision: 0, uri: 'file:///output.jpg', mime: 'image/jpeg', width: 1080, height: 1920, bytes: 512, durationMs: null });
test('pure smoke probe passes without any native or backend dependency', () => {
  assert.equal(load('tests/smoke.ts').runFoundationSmoke().checks.length, 6);
});
test('selection accepts six photos or one video, rejecting empty, duplicates, mixed media and overflow', () => {
  m.validateSelection(Array.from({ length: 6 }, (_, i) => photo(i)));
  m.validateSelection([video]);
  for (const items of [[], [photo(1), photo(1)], [photo(1), video], [video, { ...video, id: 'v2' }], Array.from({ length: 7 }, (_, i) => photo(i))]) assert.throws(() => m.validateSelection(items));
});
test('invalid dimensions and video duration never enter a composition', () => {
  for (const asset of [{ ...photo(1), width: 0 }, { ...photo(1), height: NaN }, { ...video, durationMs: Infinity }, { ...video, durationMs: 0 }, { ...photo(1), uri: '' }]) assert.throws(() => composition(asset));
});
test('collage is a single composition with 2–6 bounded photo cells', () => {
  const cells = Array.from({ length: 6 }, (_, i) => ({ id: String(i), photo: photo(i), frame: { x: 0, y: 0, width: 0.5, height: 0.3 }, transform: m.centeredTransform() }));
  const make = cells => m.createComposition('collage', { kind: 'collage', templateId: 'fixture', cells });
  assert.equal(make(cells).background.cells.length, 6);
  assert.throws(() => make(cells.slice(0, 1)));
  assert.throws(() => make([...cells, { ...cells[0], id: '7' }]));
  assert.throws(() => make([{ ...cells[0], photo: video }, cells[1]]));
  assert.throws(() => make([{ ...cells[0], frame: { x: 0.9, y: 0, width: 0.5, height: 1 } }, cells[1]]));
});
test('edits advance revision without mutating the previous composition and reject bad layers', () => {
  const initial = composition(photo(1));
  const text = { id: 'text', kind: 'text', text: 'Duyona', transform: m.centeredTransform(), fontId: 'system', color: '#fff', background: null, alignment: 'center', fontSize: 0.05, width: 0.8 };
  const next = m.reviseComposition(initial, { background: initial.background, layers: [text] });
  assert.equal(initial.layers.length, 0); assert.equal(next.revision, 1);
  assert.throws(() => m.reviseComposition(initial, { background: initial.background, layers: [text, text] }));
  assert.throws(() => m.reviseComposition(initial, { background: initial.background, layers: [{ ...text, transform: { ...text.transform, scale: 0 } }] }));
});
test('export requires current revision, local nonempty file, exact dimensions and correct animation format', () => {
  const initial = composition(photo(1));
  m.validateExport(initial, file());
  for (const patch of [{ revision: 1 }, { compositionId: 'other' }, { uri: 'https://example.test/file' }, { bytes: 0 }, { width: 1920 }, { durationMs: 10 }]) assert.throws(() => m.validateExport(initial, { ...file(), ...patch }));
  const clip = composition(video);
  assert.throws(() => m.validateExport(clip, file()));
  m.validateExport(clip, { ...file(), mime: 'video/mp4', durationMs: 2500 });
  const animated = m.reviseComposition(initial, { background: initial.background, layers: [{ id: 'gif', kind: 'sticker', width: 0.3, height: 0.2, transform: m.centeredTransform(), content: { kind: 'gif', providerId: 'fixture', localUri: 'file:///fixture.gif', durationMs: 1000 } }] });
  assert.equal(m.needsVideoExport(animated), true);
  assert.throws(() => m.validateExport(animated, { ...file(), revision: 1 }));
});
test('publication only accepts an explicit audience and a valid current export', () => {
  const request = { requestId: 'request', audience: 'public', composition: composition(photo(1)), file: file() };
  m.validatePublication(request);
  assert.throws(() => m.validatePublication({ ...request, audience: 'private' }));
  assert.throws(() => m.validatePublication({ ...request, requestId: '' }));
});
test('expiry obeys server expiry and 24h cap, excludes invalid/future timestamps', () => {
  const item = { id: 'id', authorId: 'author', kind: 'photo', mediaUrl: 'url', createdAtMs: 1000, expiresAtMs: 1000 + m.STORY_LIFETIME_MS * 2, likedByMe: false };
  assert.equal(m.isStoryActive(item, 999), false);
  assert.equal(m.isStoryActive(item, 1000), true);
  assert.equal(m.isStoryActive(item, 1000 + m.STORY_LIFETIME_MS), false);
  assert.equal(m.isStoryActive({ ...item, expiresAtMs: 2000 }, 2000), false);
  assert.equal(m.isStoryActive(item, NaN), false);
});
