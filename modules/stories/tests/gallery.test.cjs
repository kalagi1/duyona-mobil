const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const { togglePhotoSelection, galleryAccess, formatDuration } = load('gallery/model.ts');
const { createGalleryPager } = load('gallery/pager.ts');
const { collageTemplates, makeCollage } = load('collage/templates.ts');
const { constrainPlacement, cellImageRect, gesturePlacement } = load('collage/placement.ts');
const { createCompositionWriter } = load('storage/compositionWriter.ts');
const { createComposition } = load('core/composition.ts');
const item = id => ({ id: String(id), kind: 'photo', thumbnailUri: `ph://${id}`, durationMs: 0 });
const photo = id => ({ id: String(id), kind: 'photo', uri: `file:///${id}.jpg`, width: 1200, height: 1600 });
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('selection preserves tap order, renumbers removal, caps six and excludes video', () => {
  let selected = [];
  for (const id of [5, 1, 4, 2, 6, 3]) selected = togglePhotoSelection(selected, item(id));
  assert.deepEqual(selected.map(x => x.id), ['5','1','4','2','6','3']);
  assert.throws(() => togglePhotoSelection(selected, item(7)), /6/);
  selected = togglePhotoSelection(selected, item(1));
  selected = togglePhotoSelection(selected, item(1));
  assert.deepEqual(selected.map(x => x.id), ['5','4','2','6','3','1']);
  assert.throws(() => togglePhotoSelection([], { ...item(9), kind: 'video' }), /fotoğraf/);
});
test('permissions distinguish limited, denied, blocked and full library access', () => {
  assert.equal(galleryAccess({ granted: false, canAskAgain: false, accessPrivileges: 'limited' }), 'limited');
  assert.equal(galleryAccess({ granted: true, canAskAgain: true, accessPrivileges: 'all' }), 'full');
  assert.equal(galleryAccess({ granted: false, canAskAgain: true }), 'denied');
  assert.equal(galleryAccess({ granted: false, canAskAgain: false }), 'blocked');
  assert.equal(formatDuration(65000), '1:05');
});
test('album changes ignore late pages from the previous album', async () => {
  const a = deferred(), b = deferred(), snapshots = [];
  const pager = createGalleryPager(album => album === 'a' ? a.promise : b.promise, value => snapshots.push(value));
  const first = pager.reset('a'), second = pager.reset('b');
  b.resolve({ items: [item('b')], nextOffset: null }); await second;
  a.resolve({ items: [item('a')], nextOffset: null }); await first;
  assert.deepEqual(snapshots.at(-1).items.map(x => x.id), ['b']);
});
test('paging serializes onEndReached, deduplicates, retries the same offset and terminates empty pages', async () => {
  const first = deferred(), calls = [], snapshots = []; let fail = true;
  const pager = createGalleryPager(async (_, offset) => { calls.push(offset); if (offset === 0) return first.promise; if (fail) { fail = false; throw new Error('native error'); } return { items: [item(1), item(2)], nextOffset: null }; }, value => snapshots.push(value));
  const run = pager.reset(null); await pager.next(); assert.deepEqual(calls, [0]);
  first.resolve({ items: [item(1)], nextOffset: 60 }); await run;
  await pager.next(); assert.ok(snapshots.at(-1).error);
  await pager.next(); await pager.next();
  assert.deepEqual(calls, [0, 60, 60]); assert.deepEqual(snapshots.at(-1).items.map(x => x.id), ['1','2']);
  const empty = createGalleryPager(async () => ({ items: [], nextOffset: null }), value => snapshots.push(value));
  await empty.reset(null); assert.equal(snapshots.at(-1).hasMore, false);
});
test('revoked access and unmount suppress pending gallery responses', async () => {
  const request = deferred(), snapshots = [];
  const pager = createGalleryPager(() => request.promise, value => snapshots.push(value));
  const run = pager.reset(null); pager.clear(); pager.dispose(); const count = snapshots.length;
  request.resolve({ items: [item(1)], nextOffset: 60 }); await run;
  assert.equal(snapshots.length, count); assert.deepEqual(snapshots.at(-1).items, []);
});
test('every 2–6-photo template tiles exactly one canvas, without overlap, preserving selection order', () => {
  for (let count = 2; count <= 6; count++) {
    const photos = Array.from({ length: count }, (_, i) => photo(count - i));
    for (const template of collageTemplates(count)) {
      const collage = makeCollage(photos, template.id);
      assert.equal(collage.cells.length, count);
      assert.deepEqual(collage.cells.map(x => x.photo.id), photos.map(x => x.id));
      assert.doesNotThrow(() => createComposition('collage', collage));
      assert.ok(Math.abs(template.frames.reduce((sum, f) => sum + f.width * f.height, 0) - 1) < 1e-9);
      template.frames.forEach((a, i) => template.frames.slice(i + 1).forEach(b => {
        const intersection = Math.max(0, Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)) * Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
        assert.ok(intersection < 1e-9);
      }));
    }
  }
  assert.throws(() => makeCollage([photo(1)]));
  assert.throws(() => makeCollage([photo(1), photo(1)]));
  assert.throws(() => makeCollage([photo(1), photo(2)], 'old-template'));
});
test('cell zoom and placement keep the image covering its own cell', () => {
  for (const dimensions of [{ width: 2000, height: 500 }, { width: 500, height: 2000 }]) {
    for (const scale of [.1, 1, 2, 9]) for (const x of [-100, .5, 100]) {
      const t = constrainPlacement(dimensions, 120, 240, { x, y: x, scale, rotation: 0 });
      const rect = cellImageRect(dimensions, 120, 240, t);
      assert.ok(t.scale >= 1 && t.scale <= 4);
      assert.ok(rect.left <= 1e-8 && rect.top <= 1e-8);
      assert.ok(rect.left + rect.width >= 120 - 1e-8 && rect.top + rect.height >= 240 - 1e-8);
    }
  }
  const zoom = gesturePlacement({ x: .5, y: .5, scale: 1, rotation: 0 }, 100, 100, 0, 0, 2, 25, 25);
  assert.deepEqual(zoom, { x: .75, y: .75, scale: 2, rotation: 0 });
});
test('composition writes serialize and coalesce to the newest placement', async () => {
  const first = deferred(), saved = [], states = [];
  const writer = createCompositionWriter(async value => { saved.push(value.revision); if (value.revision === 1) await first.promise; }, state => states.push(state));
  writer.write({ revision: 1 }); writer.write({ revision: 2 }); writer.write({ revision: 3 });
  assert.deepEqual(saved, [1]); first.resolve(); await tick();
  assert.deepEqual(saved, [1,3]); assert.equal(states.at(-1), 'saved');
});
test('failed collage writes retain latest revision for retry; dispose suppresses UI callbacks', async () => {
  let fail = true; const states = [], saved = [];
  const writer = createCompositionWriter(async value => { if (fail) throw new Error('disk full'); saved.push(value.revision); }, state => states.push(state));
  writer.write({ revision: 1 }); await tick(); assert.equal(states.at(-1), 'error');
  fail = false; writer.retry(); await tick(); assert.deepEqual(saved, [1]);
  writer.dispose(); const count = states.length; writer.write({ revision: 2 }); await tick();
  assert.equal(states.length, count); assert.deepEqual(saved, [1,2]);
});
test('queued selection actions retain order and recover cleanly after a limit error', () => {
  const { photoSelectionReducer } = load('gallery/model.ts');
  let state = { items: [], error: null };
  for (let i = 1; i <= 7; i++) state = photoSelectionReducer(state, { type: 'toggle', item: item(i) });
  assert.deepEqual(state.items.map(x => x.id), ['1','2','3','4','5','6']);
  assert.match(state.error, /6/);
  state = photoSelectionReducer(state, { type: 'toggle', item: item(2) });
  assert.equal(state.error, null);
  assert.deepEqual(state.items.map(x => x.id), ['1','3','4','5','6']);
  assert.deepEqual(photoSelectionReducer(state, { type: 'reset' }), { items: [], error: null });
});
