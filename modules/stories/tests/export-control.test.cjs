/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
function control(renderExport, save) {
  const states = []; let onAppState;
  const deps = {'../ui/StoryProgress':{__esModule:true,default:'StoryProgress'},
    react: { useRef: current => ({ current }), useState: initial => [initial, value => states.push(value)], useEffect: effect => effect() },
    'react/jsx-runtime': {},
    'react-native': { StyleSheet: { create: value => value }, AppState: { addEventListener: (_, callback) => { onAppState = callback; return { remove() {} }; } } },
    './render': { renderStory: renderExport }, './native': { exportNative: () => ({ saveToLibraryAsync: save }) },
  };
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../export/ExportControl.tsx'), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw Error(name); return deps[name]; }, m, m.exports);
  return { api: m.exports.useStoryExport({ current: { capture: async () => '/var/tmp/scene.png' } }), states, background: () => onAppState('background') };
}
const composition = { id: 'test', revision: 2 };
const file = { uri: 'file:///output.jpg', compositionId: 'test', revision: 2 };
test('Save only reports success after the real library operation resolves; permission retry reuses the valid export', async () => {
  let renders=0, saves=0, finishSave;
  const c=control(async ()=>{renders++;return file;}, async uri=>{
    assert.equal(uri,file.uri); saves++;
    if(saves===1)throw Error('PHOTO_PERMISSION');
    await new Promise(resolve=>{finishSave=resolve;}); return 'photos-id';
  });
  await c.api.start(composition);
  assert.equal(c.states.at(-1).phase,'error'); assert.match(c.states.at(-1).error,/PHOTO_PERMISSION/);
  const retry=c.api.start(composition);
  assert.equal(c.states.at(-1).phase,'saving'); assert.equal(renders,1);
  c.background(); // Photos authorization/inactive state must not cancel a save.
  finishSave(); await retry;
  assert.equal(c.states.at(-1).phase,'saved'); assert.equal(saves,2);
});
test('snapshot failure never calls Photos and a new revision cannot reuse an old export', async () => {
  let renders=0, saves=0;
  const c=control(async scene=>{renders++;if(renders===1)throw Error('capture failed');return {...file,revision:scene.revision};}, async()=>{saves++;return 'id';});
  await c.api.start(composition); assert.equal(saves,0); assert.equal(c.states.at(-1).phase,'error');
  await c.api.start(composition); await c.api.start({...composition,revision:3});
  assert.equal(renders,3); assert.equal(saves,2);
});
test('background cancellation and duplicate taps cannot save a partial render', async () => {
  let saves=0, renders=0, observedSignal;
  const c=control(async (_,capture,signal)=>{
    renders++;observedSignal=signal;await capture({});
    await new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(Error('EXPORT_CANCELLED')),{once:true});});
    return file;
  },async()=>{saves++;return 'id';});
  const first=c.api.start(composition); await Promise.resolve();
  await c.api.start(composition); assert.equal(renders,1);
  c.background(); await first;
  assert.equal(observedSignal.aborted,true); assert.equal(saves,0); assert.equal(c.states.at(-1),null);
});
