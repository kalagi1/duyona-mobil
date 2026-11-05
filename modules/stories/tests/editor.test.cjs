const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const { createEditorHistory, editHistory, editorDirty } = load('editor/history.ts');
const { createComposition, centeredTransform } = load('core/composition.ts');
const { makeCollage, collageTemplates, switchCollageTemplate } = load('collage/templates.ts');
const { constrainMedia, transformGesture, normalizeAngle } = load('editor/geometry.ts');
const { constrainPlacement, cellImageRect } = load('collage/placement.ts');
const { createCompositionWriter } = load('storage/compositionWriter.ts');
const photo = id => ({ id: String(id), kind: 'photo', uri: `file:///${id}.jpg`, width: 1200, height: 1600 });
const single = (video = false) => createComposition('editor', { kind: 'single', asset: video ? { ...photo(1), kind: 'video', durationMs: 3000, hasAudio: true } : photo(1), transform: centeredTransform(), muted: false });
const scene = value => JSON.stringify({ background: value.background, layers: value.layers });
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };
const tick = () => new Promise(resolve => setImmediate(resolve));

test('edit, undo, redo and cancel preserve monotonic storage revisions and the entry scene', () => {
  const initial = single();
  let state = createEditorHistory(initial);
  assert.equal(editorDirty(state), false);
  state = editHistory(state, { type: 'transform', transform: { x: .4, y: .6, scale: .8, rotation: .3 } });
  const moved = scene(state.present);
  assert.equal(editorDirty(state), true); assert.equal(state.past.length, 1);
  state = editHistory(state, { type: 'undo' }); assert.equal(scene(state.present), scene(initial)); assert.equal(state.present.revision, 2);
  state = editHistory(state, { type: 'redo' }); assert.equal(scene(state.present), moved); assert.equal(state.present.revision, 3);
  state = editHistory(state, { type: 'cancel' }); assert.equal(scene(state.present), scene(initial)); assert.equal(state.present.revision, 4);
  assert.equal(editorDirty(state), false); assert.equal(state.past.length, 0);
  assert.equal(scene(initial), scene(single()));
});
test('new edits after undo discard redo; no-op gestures do not consume history; history is bounded', () => {
  let state = createEditorHistory(single());
  assert.equal(editHistory(state, { type: 'undo' }), state);
  assert.equal(editHistory(state, { type: 'transform', transform: centeredTransform() }), state);
  for (let i = 1; i < 80; i++) state = editHistory(state, { type: 'transform', transform: { ...centeredTransform(), rotation: i / 100 } });
  assert.equal(state.past.length, 60);
  state = editHistory(state, { type: 'undo' }); assert.equal(state.future.length, 1);
  state = editHistory(state, { type: 'transform', transform: { ...centeredTransform(), scale: 2 } }); assert.equal(state.future.length, 0);
});
test('template switches preserve every source, cell identity, transform and existing layer', () => {
  for (let count = 2; count <= 6; count++) {
    const original = makeCollage(Array.from({ length: count }, (_, i) => photo(i)));
    const edited = { ...original, cells: original.cells.map((cell, index) => ({ ...cell, transform: { x: .4, y: .6, scale: 1.5 + index / 10, rotation: .2 } })) };
    const changed = switchCollageTemplate(edited, `split-${count}`);
    assert.deepEqual(changed.cells.map(x => [x.id, x.photo, x.transform]), edited.cells.map(x => [x.id, x.photo, x.transform]));
    assert.deepEqual(switchCollageTemplate(changed, `grid-${count}`), edited);
    const layer = { id: 'preserved', kind: 'text', text: 'existing', transform: centeredTransform(), fontId: 'system', color: '#fff', background: null, alignment: 'center', fontSize: .05, width: .8 };
    const composition = { ...createComposition('collage', edited), layers: [layer] };
    let state = editHistory(createEditorHistory(composition), { type: 'template', templateId: `split-${count}` });
    assert.deepEqual(state.present.layers, [layer]);
    state = editHistory(state, { type: 'undo' }); assert.equal(scene(state.present), scene(composition));
  }
});
test('mute is undoable, persisted in the scene, and cancel restores the state at editor entry', () => {
  const entry = { ...single(true), revision: 9 };
  let state = editHistory(createEditorHistory(entry), { type: 'mute' });
  assert.equal(state.present.background.muted, true);
  state = editHistory(state, { type: 'undo' }); assert.equal(state.present.background.muted, false);
  state = editHistory(state, { type: 'redo' }); assert.equal(state.present.background.muted, true);
  state = editHistory(state, { type: 'cancel' }); assert.equal(state.present.revision, 13); assert.equal(state.present.background.muted, false);
  const image = createEditorHistory(single()); assert.equal(editHistory(image, { type: 'mute' }), image);
});
test('combined gesture preserves the finger anchor through scaling and rotation', () => {
  const start = centeredTransform();
  const moved = transformGesture(start, 100, 100, 0, 0, 2, Math.PI/2, 25, 25);
  assert.ok(Math.abs(moved.x + .25) < 1e-10); assert.ok(Math.abs(moved.y - .75) < 1e-10);
  assert.equal(moved.scale, 2); assert.equal(moved.rotation, Math.PI/2);
  assert.ok(Math.abs(normalizeAngle(Math.PI * 2 + .2) - .2) < 1e-10);
  const bounded = constrainMedia({ x: -2, y: 3, scale: 100, rotation: 100 });
  assert.equal(bounded.x, 0); assert.equal(bounded.y, 1); assert.equal(bounded.scale, 6);
  assert.equal(constrainMedia({ ...start, scale: .01 }).scale, .25);
});
test('rotated collage sources cover all four cell corners across every template', () => {
  for (let count = 2; count <= 6; count++) for (const template of collageTemplates(count)) for (const frame of template.frames) {
    const width = 1080 * frame.width, height = 1920 * frame.height;
    for (const asset of [{ width: 1200, height: 1600 }, { width: 2000, height: 500 }, { width: 500, height: 2000 }]) {
      for (const angle of [0, .2, .7, Math.PI/2, 2.1, -2.7]) {
        const value = constrainPlacement(asset, width, height, { x: 10, y: -5, scale: 1.1, rotation: angle });
        const rect = cellImageRect(asset, width, height, value);
        const c = Math.cos(value.rotation), s = Math.sin(value.rotation);
        for (const x of [0, width]) for (const y of [0, height]) {
          const dx = x - value.x * width, dy = y - value.y * height;
          assert.ok(Math.abs(c * dx + s * dy) <= rect.width / 2 + 1e-7);
          assert.ok(Math.abs(-s * dx + c * dy) <= rect.height / 2 + 1e-7);
        }
      }
    }
  }
});
test('cancel waits for all earlier writes and durable restoration before permitting exit', async () => {
  const first = deferred(), last = deferred(), saved = [];
  const writer = createCompositionWriter(async value => { saved.push(value.revision); await (value.revision === 1 ? first.promise : last.promise); }, () => {});
  writer.write({ revision: 1 }); writer.write({ revision: 2 }); writer.write({ revision: 3 });
  let finished = false; const wait = writer.whenSaved().then(() => { finished = true; });
  first.resolve(); await tick(); assert.equal(finished, false); assert.deepEqual(saved, [1,3]);
  last.resolve(); await wait; assert.equal(finished, true);
});
test('failed restore blocks exit until retry succeeds', async () => {
  let fail = true;
  const writer = createCompositionWriter(async () => { if (fail) throw new Error('disk'); }, () => {});
  writer.write({ revision: 1 }); const wait = writer.whenSaved();
  await assert.rejects(wait, /kaydedilemedi/);
  await assert.rejects(writer.whenSaved(), /kaydedilemedi/);
  fail = false; writer.retry(); await writer.whenSaved();
});

test('autosave coalesces rapid text edits and flushes latest state on background/exit', async () => {
 const saved=[],writer=createCompositionWriter(async value=>{saved.push(value.revision);},()=>{},1000);
 writer.write({revision:1});writer.write({revision:2});writer.write({revision:3});assert.deepEqual(saved,[]);
 writer.retry();await writer.whenSaved();assert.deepEqual(saved,[3]);
 writer.write({revision:4});writer.dispose();await writer.whenSaved();assert.deepEqual(saved,[3,4]);
});
