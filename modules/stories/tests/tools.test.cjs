const { Buffer } = require('node:buffer');
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const { newText, newSticker, safeLink } = load('editor/tools.ts');
const { createComposition, centeredTransform, validateComposition, needsVideoExport } = load('core/composition.ts');
const { createEditorHistory, editHistory } = load('editor/history.ts');
const { gifMetadata, decodeBase64, giphyMediaUrl } = load('stickers/gif.ts');
const base = () => createComposition('qa', { kind: 'single', asset: { id: 'photo', kind: 'photo', uri: 'file:///source.jpg', width: 1080, height: 1920 }, transform: centeredTransform(), muted: false });
const text = () => ({ ...newText(), text: 'Duyona', fontId: 'serif', background: '#B55239', alignment: 'right' });

test('text, sticker, movement, ink, eraser and deletion each undo/redo without changing source media', () => {
  let state = createEditorHistory(base());
  const title = text(), sticker = newSticker({ kind: 'emoji', value: '✨' });
  const brush = { id: 'brush', kind: 'stroke', tool: 'brush', color: '#fff', width: .03, points: [{ x: .2, y: .7 }, { x: .8, y: .7 }] };
  const actions = [
    { type: 'put-layer', layer: title }, { type: 'put-layer', layer: sticker },
    { type: 'put-layer', layer: { ...title, transform: { x: .25, y: .4, scale: 2, rotation: .7 } } },
    { type: 'put-layer', layer: brush }, { type: 'put-layer', layer: { ...brush, id: 'erase', tool: 'eraser' } }, { type: 'delete-layer', id: title.id },
  ];
  for (const action of actions) {
    const before = state.present.layers;
    state = editHistory(state, action); const after = state.present.layers;
    state = editHistory(state, { type: 'undo' }); assert.deepEqual(state.present.layers, before);
    state = editHistory(state, { type: 'redo' }); assert.deepEqual(state.present.layers, after);
  }
  assert.deepEqual(state.present.background, base().background);
  state = editHistory(state, { type: 'cancel' }); assert.deepEqual(state.present.layers, []);
});
test('editing a saved layer preserves identity/z-order; a fresh edit invalidates redo', () => {
  const a = text(), b = newSticker({ kind: 'link', url: 'https://duyona.com/', label: 'Duyona' });
  let state = createEditorHistory({ ...base(), layers: [a, b] });
  state = editHistory(state, { type: 'put-layer', layer: { ...a, color: '#F5CB63', fontSize: .08 } });
  assert.deepEqual(state.present.layers.map(v => v.id), [a.id, b.id]);
  state = editHistory(state, { type: 'undo' });
  state = editHistory(state, { type: 'delete-layer', id: b.id });
  assert.equal(state.future.length, 0);
  assert.equal(editHistory(state, { type: 'delete-layer', id: 'absent' }), state);
});
test('URLs reject executable schemes and embedded credentials; structured sticker metadata is validated', () => {
  assert.equal(safeLink('duyona.com'), 'https://duyona.com/');
  for (const input of ['javascript://a.test', 'file:///x', 'https://user:pass@example.com', 'https://']) assert.throws(() => safeLink(input));
  for (const content of [ { kind: 'location', placeId: '1', label: 'test', latitude: 91, longitude: 0 }, { kind: 'mention', userId: '', label: 'fake' }, { kind: 'gif', providerId: 'giphy:a', localUri: 'https://example.com/x.gif', durationMs: 100 }, { kind: 'link', url: 'javascript:alert(1)', label: 'bad' } ]) assert.throws(() => validateComposition({ ...base(), layers: [newSticker(content)] }));
  const c = { ...base(), layers: [newSticker({ kind: 'gif', providerId: 'giphy:a', localUri: 'file:///clip.gif', durationMs: 240 })] };
  validateComposition(c); assert.equal(needsVideoExport(c), true);
});
function animatedGif() {
  const header = [...Buffer.from('GIF89a'), 1,0,1,0,0x80,0,0,0,0,0,255,255,255];
  const frame = delay => [0x21,0xf9,4,0,delay,0,0,0,0x2c,0,0,0,0,1,0,1,0,0,2,2,0x44,1,0];
  return Uint8Array.from([...header, ...frame(7), ...frame(12), 0x3b]);
}
test('GIF parser reads real frame delays and rejects static, malformed and truncated files', () => {
  const bytes = animatedGif();
  assert.deepEqual(gifMetadata(bytes), { width: 1, height: 1, durationMs: 190, frames: 2 });
  assert.deepEqual(decodeBase64(Buffer.from(bytes).toString('base64')), bytes);
  assert.throws(() => gifMetadata(bytes.slice(0, -1)));
  assert.throws(() => gifMetadata(new Uint8Array([1,2,3])));
  assert.throws(() => gifMetadata(Uint8Array.from([...bytes.slice(0, 42), 0x3b])));
  assert.throws(() => giphyMediaUrl('https://giphy.com.evil.test/a.gif'));
  assert.throws(() => giphyMediaUrl('http://media.giphy.com/a.gif'));
  assert.equal(giphyMediaUrl('https://media.giphy.com/a.gif'), 'https://media.giphy.com/a.gif');
});
