const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load({ os = 'ios', dev = false, disk = {} } = {}) {
  const calls = [], listeners = [], timers = [];
  const manager = { handleException: (error, fatal) => calls.push([error.message, fatal, disk.file && JSON.parse(disk.file).kind]) };
  class File {
    get exists() { return disk.file !== undefined; }
    write(value) { disk.file = value; }
    textSync() { return disk.file; }
    delete() { if (disk.file === undefined) throw Error('missing'); delete disk.file; }
  }
  const mocks = {
    'react-native': { Platform: { OS: os, Version: '26.1' }, AppState: { addEventListener: (_, fn) => listeners.push(fn) } },
    'expo-file-system': { File, Paths: { document: '' } }, 'expo-updates': { updateId: 'update-1' },
    'react-native/Libraries/Core/ExceptionsManager': { default: manager },
  };
  const code = ts.transpileModule(fs.readFileSync('app/src/lib/crashRecorder.js', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports,__DEV__,setTimeout,clearTimeout){' + code + '\n})')(
    name => mocks[name], module, module.exports, dev, fn => { timers.push(fn); return timers.length; }, id => { timers[id - 1] = null; });
  return { ...module.exports, manager, calls, listeners, disk, flush: () => timers.splice(0).forEach(fn => fn?.()) };
}

test('fatal error is on disk before the native handler closes the app, and is shown once', () => {
  const app = load(); app.installCrashRecorder(); app.trackStep('yukleniyor');
  app.manager.handleException(Object.assign(new TypeError('x is undefined'), { componentStack: '\n in Feed' }), true);
  assert.deepEqual(app.calls, [['x is undefined', true, 'js']]);
  const next = load({ disk: app.disk }), record = next.takePreviousCrash();
  const text = next.formatCrash(record);
  for (const part of ['TypeError: x is undefined', 'yukleniyor', 'update-1', 'in Feed']) assert.ok(text.includes(part), part);
  assert.equal(next.takePreviousCrash(), null);
});

test('non-fatal errors pass through without a report', () => {
  const app = load(); app.installCrashRecorder(); app.manager.handleException(new Error('soft'), false);
  assert.equal(app.calls.length, 1); assert.equal(app.takePreviousCrash(), null);
});

test('native crash leaves the last step; success or going to background leaves nothing', () => {
  const crashed = load(); crashed.installCrashRecorder(); crashed.trackStep('a'); crashed.trackStep('b');
  assert.match(crashed.formatCrash(crashed.takePreviousCrash()), /iPhone tarafı[\s\S]*a > b/);
  const done = load(); done.installCrashRecorder(); done.trackStep('a'); done.finishSteps();
  assert.ok(done.disk.file); done.flush(); assert.equal(done.disk.file, undefined);
  const closed = load(); closed.installCrashRecorder(); closed.trackStep('a'); closed.listeners[0]('background');
  assert.equal(closed.disk.file, undefined);
});

test('Android and development builds are untouched', () => {
  for (const options of [{ os: 'android' }, { dev: true }]) {
    const app = load(options), original = app.manager.handleException;
    app.installCrashRecorder(); app.trackStep('a');
    assert.equal(app.manager.handleException, original); assert.equal(app.disk.file, undefined);
  }
});

test('steps or cleanup running after the fatal error cannot erase it', () => {
  const app = load(); app.installCrashRecorder(); app.trackStep('fotograf 1 hazirlaniyor');
  app.manager.handleException(new Error('asil hata'), true);
  app.trackStep('yukleniyor'); app.finishSteps(); app.flush(); app.listeners[0]('background');
  assert.match(app.formatCrash(app.takePreviousCrash()), /JavaScript[\s\S]*asil hata/);
});
