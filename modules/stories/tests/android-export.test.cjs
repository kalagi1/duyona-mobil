/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');
const { createComposition, centeredTransform, androidBlocker } = load('core/composition.ts');
const { newSticker, newText } = load('editor/tools.ts');
const { ORIGINAL } = load('filters/model.ts');
const scene = (kind = 'photo', extra = {}) => createComposition('test', { kind: 'single', asset: { id: 'a', kind, uri: 'file:///a', width: 1080, height: 1920, ...(kind === 'video' ? { durationMs: 5000 } : {}), ...extra }, transform: centeredTransform(), muted: false });
const gif = () => newSticker({ kind: 'gif', providerId: 'qa', localUri: 'file:///a.gif', durationMs: 5300 });
const warm = { ...ORIGINAL, preset: 'Warm' };
const music = { track: { uri: 'file:///m.mp3' }, startMs: 0, endMs: 3000, volume: 1 };
function run(file, deps) {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw Error(name); return deps[name]; }, m, m.exports);
  return m.exports;
}
function renderer(OS, videoEncoder) {
  const used = [];
  const api = run('../export/render.ts', {
    'react-native': { Platform: { OS } }, '../core/composition': load('core/composition.ts'), './native': { videoExportAvailable: () => videoEncoder },
    './exporter': { renderExport: async (...args) => { used.push('video'); return args; } }, './still': { renderStill: async (...args) => { used.push('still'); return args; } },
  });
  return { ...api, used };
}
test('without the encoder Android still blocks every moving story with the old message', () => {
  assert.equal(androidBlocker(scene(), false), '');
  assert.match(androidBlocker(scene('video'), false), /video, müzik, GIF/);
  assert.match(androidBlocker({ ...scene(), music }, false), /video, müzik, GIF/);
  assert.match(androidBlocker({ ...scene(), layers: [gif()] }, false), /video, müzik, GIF/);
});
test('with the encoder video, music and overlays pass; GIF, animation, captions and filters are named', () => {
  const text = { ...newText(), text: 'selam' };
  assert.equal(androidBlocker({ ...scene('video'), layers: [text], music }, true), '');
  assert.equal(androidBlocker({ ...scene(), music }, true), '');
  assert.equal(androidBlocker(scene('video', { filter: ORIGINAL }), true), '');
  assert.match(androidBlocker({ ...scene('video'), layers: [gif()] }, true), /GIF, animasyon/);
  assert.match(androidBlocker({ ...scene(), layers: [{ ...text, animation: { enter: 'fade' } }] }, true), /GIF, animasyon/);
  assert.match(androidBlocker({ ...scene('video'), captions: { burnIn: true } }, true), /altyazı/);
  assert.match(androidBlocker(scene('video', { filter: warm }), true), /filtreli/);
  assert.match(androidBlocker(scene('photo', { filter: warm }), true), /filtreli/);
});
test('Android sends only moving stories to the encoder; iOS always uses it', async () => {
  const android = renderer('android', true), args = ['capture', 'signal', 'progress'];
  assert.deepEqual((await android.renderStory(scene('video'), ...args)).slice(1), args);
  await android.renderStory({ ...scene(), music }, ...args); await android.renderStory(scene(), ...args);
  assert.deepEqual(android.used, ['video', 'video', 'still']);
  const ios = renderer('ios', false); await ios.renderStory(scene(), ...args); await ios.renderStory({ ...scene(), layers: [gif()] }, ...args);
  assert.deepEqual(ios.used, ['video', 'video']);
});
test('blocked Android stories never reach a renderer', async () => {
  const old = renderer('android', false), current = renderer('android', true);
  await assert.rejects(old.renderStory(scene('video')), /video, müzik, GIF/); await assert.rejects(current.renderStory({ ...scene(), layers: [gif()] }), /GIF, animasyon/);
  assert.deepEqual([...old.used, ...current.used], []);
});
test('encoder detection and error text come from the native module', () => {
  let native = null;
  const api = run('../export/native.ts', { 'expo-modules-core': { requireOptionalNativeModule: () => native }, expo: { requireOptionalNativeModule: () => native } });
  assert.equal(api.videoExportAvailable(), false);
  native = { audioVersion: 1 }; assert.equal(api.videoExportAvailable(), false);
  native = { videoExportVersion: 1 }; assert.equal(api.videoExportAvailable(), true);
  assert.equal(api.nativeError(Error("Call to function 'StoryMediaExport.exportAsync' has been rejected.\n→ Caused by: EXPORT_CANCELLED")).message, 'EXPORT_CANCELLED');
  const plain = Error('PHOTO_PERMISSION'); assert.equal(api.nativeError(plain), plain);
});
