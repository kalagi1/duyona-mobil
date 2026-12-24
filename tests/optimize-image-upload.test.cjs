const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// iPhone: react-native'in tamamina dokunmak (import()) PushNotificationIOS'u yukler ve uygulamayi kapatir.
function load({ sizes = {} } = {}) {
  const fatal = [], resized = [], sources = [], measured = [];
  const reactNative = {
    __esModule: false,
    Image: { getSize: (uri, done) => { measured.push(uri); done(3000, 2000); } },
    get PushNotificationIOS() { fatal.push('PushNotificationIOS'); throw Error('new NativeEventEmitter() requires a non-null argument.'); },
  };
  const mocks = {
    'react-native': reactNative,
    'expo-file-system/legacy': { cacheDirectory: 'file:///cache/', getInfoAsync: async uri => ({ size: sizes[uri] ?? (uri.includes('small') ? 1000 : 5000000) }) },
    'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async (uri, actions) => { resized.push(actions); sources.push(uri); return { uri: sources.length > 1 ? 'file:///small-2.jpg' : 'file:///small.jpg' }; } },
  };
  const code = ts.transpileModule(fs.readFileSync('app/src/lib/optimizeImageUpload.js', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  // Metro'nun import() davranisi: paketin butun alanlarini tek tek okur.
  const metro = { __importStar: all => ({ ...all }) };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})').call(metro, name => mocks[name], module, module.exports);
  return { ...module.exports, fatal, resized, sources, measured };
}

test('photo without known dimensions is measured and resized without loading all of react-native', async () => {
  const app = load();
  const file = await app.optimizeImageForUpload({ uri: 'file:///photo.jpg', type: 'image/jpeg', name: 'photo.jpg' }, 'image');
  assert.deepEqual(app.fatal, []);
  assert.equal(file.uri, 'file:///small.jpg');
  assert.deepEqual(app.resized, [[{ resize: { width: 1600 } }]]);
});

test('no source file imports the whole react-native package dynamically', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : /\.[jt]sx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
  const bad = ['app', 'modules', 'hooks', 'games'].filter(d => fs.existsSync(d)).flatMap(walk).filter(f => /await import\(['"]react-native['"]\)/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(bad, []);
});

test('known dimensions skip measuring, and the second pass starts from the first result', async () => {
  const app = load({ sizes: { 'file:///small.jpg': 900000 } });
  const file = await app.optimizeImageForUpload({ uri: 'file:///photo.jpg', type: 'image/jpeg', name: 'photo.jpg', width: 3024, height: 4032 }, 'image');
  assert.deepEqual(app.measured, []);
  assert.deepEqual(app.sources, ['file:///photo.jpg', 'file:///small.jpg']);
  assert.deepEqual(app.resized, [[{ resize: { height: 1600 } }], [{ resize: { height: 1280 } }]]);
  assert.equal(file.uri, 'file:///small-2.jpg');
});
