/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function adapter({ rows = [], getUri = async () => 'file:///photo.heic', image = {}, inspectVideo = async () => ({ kind: 'video', uri: 'file:///owned.mov', width: 1080, height: 1920, durationMs: 3000, hasAudio: true }) } = {}) {
  const calls = [], releases = [];
  class Query {
    within(...args) { calls.push(['filter', ...args]); return this; }
    orderBy(value) { calls.push(['sort', value]); return this; }
    offset(value) { calls.push(['offset', value]); return this; }
    limit(value) { calls.push(['limit', value]); return this; }
    album(value) { calls.push(['album', value.id]); return this; }
    async exeForMetadata() { return rows; }
  }
  class Album { constructor(id) { this.id = id; } }
  class Asset { constructor(id) { calls.push(['asset', id]); } getUri() { return getUri(); } }
  const deps = {
    'expo-media-library': { Query, Album, Asset, AssetField: { MEDIA_TYPE: 'mediaType', CREATION_TIME: 'creationTime' }, MediaType: { IMAGE: 'image', VIDEO: 'video' } },
    'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, ImageManipulator: { manipulate(uri) { calls.push(['normalize', uri]); return { renderAsync: async () => ({ saveAsync: async options => { calls.push(['save', options]); return { uri: 'file:///normalized.jpg', width: 1600, height: 1200 }; }, release: () => releases.push('image'), ...image }), release: () => releases.push('context') }; } } },
    '../storage/captures': { inspectVideo },
  };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../gallery/library.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw new Error(name); return deps[name]; }, module, module.exports);
  return { ...module.exports, calls, releases };
}
test('SDK 57 asset URIs are used unchanged; page metadata never downloads original files', async () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({ id: `ph://id-${i}/L0/001`, mediaType: i ? 'image' : 'video', duration: i ? null : 3000 }));
  const f = adapter({ rows });
  const page = await f.loadLibraryPage('album-id', 120);
  assert.equal(page.items[0].thumbnailUri, 'ph://id-0/L0/001');
  assert.equal(page.items[0].kind, 'video'); assert.equal(page.items[0].durationMs, 3000);
  assert.equal(page.nextOffset, 180);
  assert.ok(f.calls.some(x => x[0] === 'limit' && x[1] === 60));
  assert.ok(f.calls.some(x => x[0] === 'album' && x[1] === 'album-id'));
  assert.ok(!f.calls.some(x => x[0] === 'asset' || x[0] === 'normalize'));
});
test('selected photos become normalized local JPEGs and release native image buffers', async () => {
  const f = adapter();
  const result = await f.resolveLibraryItem({ id: 'ph://photo', kind: 'photo' }, new AbortController().signal);
  assert.equal(result.uri, 'file:///normalized.jpg'); assert.equal(result.width, 1600);
  assert.deepEqual(f.releases, ['image', 'context']);
  assert.ok(f.calls.some(x => x[0] === 'save' && x[1].format === 'jpeg'));
});
test('cancelled iCloud resolution cannot proceed to normalization or publication', async () => {
  const job = new AbortController();
  const f = adapter({ getUri: async () => { job.abort(); return 'file:///cloud.heic'; } });
  await assert.rejects(() => f.resolveLibraryItem({ id: 'ph://photo', kind: 'photo' }, job.signal), /İptal/);
  assert.ok(!f.calls.some(x => x[0] === 'normalize'));
});
test('video selection uses actual video inspection, and failed photo conversion releases native buffers', async () => {
  const f = adapter();
  const result = await f.resolveLibraryItem({ id: 'ph://video', kind: 'video' }, new AbortController().signal);
  assert.equal(result.kind, 'video'); assert.equal(result.durationMs, 3000);
  assert.ok(!f.calls.some(x => x[0] === 'normalize'));
  const broken = adapter({ image: { saveAsync: async () => { throw new Error('codec'); } } });
  await assert.rejects(() => broken.resolveLibraryItem({ id: 'ph://photo', kind: 'photo' }, new AbortController().signal), /codec/);
  assert.deepEqual(broken.releases, ['image', 'context']);
});
