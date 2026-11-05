/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');

// Exercise real file copies and session recovery with Expo's filesystem boundary
// adapted to Node. This is not native camera/codec validation.
async function fixture(t, emptyCopy = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'duyona-camera-storage-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const uri = file => new URL(file).pathname;
  const native = {
    documentDirectory: `file://${dir}/`,
    makeDirectoryAsync: p => fs.mkdir(uri(p), { recursive: true }),
    copyAsync: ({ from, to }) => emptyCopy ? fs.writeFile(uri(to), '') : fs.copyFile(uri(from), uri(to)),
    getInfoAsync: async p => { try { const stat = await fs.stat(uri(p)); return { exists: true, isDirectory: stat.isDirectory(), size: stat.size }; } catch { return { exists: false }; } },
    writeAsStringAsync: (p, value) => fs.writeFile(uri(p), value),
    readAsStringAsync: p => fs.readFile(uri(p), 'utf8'),
  };
  const module = { exports: {} };
  const code = ts.transpileModule(await fs.readFile(path.join(__dirname, '../storage/captures.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const deps = { 'expo-file-system/legacy': native, 'react-native': { Image: {} }, 'expo-video': {}, '../core/composition': load('core/composition.ts'), '../core/media': load('core/media.ts'), '../collage/templates': load('collage/templates.ts') };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw new Error(name); return deps[name]; }, module, module.exports);
  const source = `file://${dir}/camera.jpg`;
  await fs.writeFile(uri(source), 'camera-file-fixture');
  return { ...module.exports, dir, source, asset: { id: 'photo', kind: 'photo', uri: source, width: 1080, height: 1920 } };
}

test('capture copies source, persists composition and recovers the latest session', async t => {
  const f = await fixture(t);
  const id = await f.persistCapture(f.asset);
  const session = await f.readCapture(id);
  assert.equal(await f.latestCapture(), id);
  assert.equal(session.composition.background.asset.width, 1080);
  assert.notEqual(session.composition.background.asset.uri, f.source);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
  // Session survives loss of the original camera cache file.
  await fs.unlink(new URL(f.source));
  assert.equal((await f.readCapture(id)).id, id);
});

test('zero-byte copies never create a recoverable session', async t => {
  const f = await fixture(t, true);
  await assert.rejects(() => f.persistCapture(f.asset), /Medya kaydedilemedi/);
  assert.equal(await f.latestCapture(), null);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
});

test('invalid media and traversal ids are rejected without reading outside storage', async t => {
  const f = await fixture(t);
  await assert.rejects(() => f.persistCapture({ ...f.asset, width: 0 }));
  await assert.rejects(() => f.readCapture('../camera.jpg'), /Geçersiz/);
  assert.equal(await f.latestCapture(), null);
});

test('missing saved media is reported and never advertised as a recoverable capture', async t => {
  const f = await fixture(t);
  const id = await f.persistCapture(f.asset);
  const session = await f.readCapture(id);
  await fs.unlink(new URL(session.composition.background.asset.uri));
  await assert.rejects(() => f.readCapture(id), /bulunamadı/);
  assert.equal(await f.latestCapture(), null);
});

test('collage persists all sources in order and restores placement edits without touching camera sessions', async t => {
  const f = await fixture(t);
  const cameraId = await f.persistCapture(f.asset);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  const session = await f.readCapture(id);
  assert.equal(session.composition.background.kind, 'collage');
  assert.deepEqual(session.composition.background.cells.map(cell => cell.photo.id), ['photo','second']);
  const next = { ...session.composition, revision: 1, background: { ...session.composition.background, cells: session.composition.background.cells.map(cell => ({ ...cell, transform: { ...cell.transform, scale: 2 } })) } };
  await f.saveCaptureComposition(id, next);
  assert.equal((await f.readCapture(id)).composition.background.cells[0].transform.scale, 2);
  assert.equal((await f.readCapture(cameraId)).composition.background.kind, 'single');
  assert.equal(await f.latestCapture(), id);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
});
test('corrupt edit metadata falls back to the preserved original collage manifest', async t => {
  const f = await fixture(t);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  await fs.writeFile(path.join(f.dir, 'duyona-stories-v1/captures', id, 'edits.json'), '{interrupted');
  assert.equal((await f.readCapture(id)).composition.revision, 0);
});
test('collage updates reject stale revisions and swapping stored sources', async t => {
  const f = await fixture(t);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  const { composition } = await f.readCapture(id);
  await assert.rejects(() => f.saveCaptureComposition(id, composition), /sürümü/);
  const changed = { ...composition, revision: 1, background: { ...composition.background, cells: composition.background.cells.map(cell => ({ ...cell, photo: { ...cell.photo, uri: 'file:///outside.jpg' } })) } };
  await assert.rejects(() => f.saveCaptureComposition(id, changed), /medya/);
});

test('all overlay metadata survives disk reload; GIF references must belong to this session and exist', async t => {
  const f = await fixture(t), id = await f.persistCapture(f.asset);
  const initial = (await f.readCapture(id)).composition;
  const tools = load('editor/tools.ts');
  const title = { ...tools.newText(), text: 'Persisted', fontId: 'handwritten' };
  const link = tools.newSticker({ kind: 'link', url: 'https://duyona.com/', label: 'Duyona' });
  const gif = tools.newSticker({ kind: 'gif', providerId: 'giphy:qa', localUri: 'file:///other-session/stickers/a.gif', durationMs: 190 });
  await assert.rejects(() => f.saveCaptureComposition(id, { ...initial, revision: 1, layers: [gif] }), /ait değil/);
  const owned = `file://${f.dir}/duyona-stories-v1/captures/${id}/stickers/a.gif`;
  const layer = { ...gif, content: { ...gif.content, localUri: owned } };
  await assert.rejects(() => f.saveCaptureComposition(id, { ...initial, revision: 1, layers: [layer] }), /bulunamadı/);
  await fs.mkdir(new URL('./', owned), { recursive: true }); await fs.writeFile(new URL(owned), 'native-download-fixture');
  const layers = [title, link, layer, { id: 'ink', kind: 'stroke', tool: 'brush', color: '#B55239', width: .02, points: [{ x:.1,y:.7 }, { x:.8,y:.7 }] }];
  await f.saveCaptureComposition(id, { ...initial, revision: 1, layers });
  assert.deepEqual((await f.readCapture(id)).composition.layers, layers);
  await f.saveCaptureComposition(id, { ...initial, revision: 2, layers: [] });
  assert.equal((await fs.stat(new URL(owned))).isFile(), true, 'undo/deletion retains GIF for redo');
});


test('iOS container relocation recovers original media and edits without rewriting originals', async t => {
  const f = await fixture(t), id = await f.persistCapture(f.asset);
  const original = (await f.readCapture(id)).composition;
  await f.saveCaptureComposition(id, { ...original, revision: 1, background: { ...original.background, transform: { ...original.background.transform, scale: 1.5 } } });
  const root = path.join(f.dir, 'duyona-stories-v1/captures', id);
  for (const name of ['session.json', 'edits.json']) {
    const file = path.join(root, name);
    await fs.writeFile(file, (await fs.readFile(file, 'utf8')).replaceAll(`file://${f.dir}/`, 'file:///var/mobile/Containers/Data/Application/OLD/Documents/'));
  }
  const oldManifest = await fs.readFile(path.join(root, 'session.json'), 'utf8');
  const restored = (await f.readCapture(id)).composition;
  assert.equal(restored.background.asset.uri, original.background.asset.uri);
  assert.equal(restored.background.transform.scale, 1.5);
  assert.equal(restored.revision, 1);
  await f.saveCaptureComposition(id, { ...restored, revision: 2 });
  assert.equal(await fs.readFile(path.join(root, 'session.json'), 'utf8'), oldManifest);
  assert.equal(await fs.readFile(new URL(original.background.asset.uri), 'utf8'), 'camera-file-fixture');
  assert.throws(() => f.rebaseSessionComposition({ ...original, background: { ...original.background, asset: { ...original.background.asset, uri: `file:///old/duyona-stories-v1/captures/${id}/../outside.jpg` } } }), /Geçersiz/);
});
