const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const anonymousPostDay = require('../app/src/lib/anonymousPostDay.js');
const at = (t, iso) => t.mock.method(Date, 'now', () => Date.parse(iso));
const FRIDAY = '2027-01-01T09:00:00Z', MONDAY = '2026-12-28T09:00:00Z';

// Render the real composer and exercise its controls; replace native views,
// permissions and upload transport so the test never publishes to an account.
function composer(profile = {}, onAlert) {
  const slots = [], setters = [], effects = [], published = [], routes = [];
  let cursor = 0, dirty = false, tree;
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const hooks = { ...React,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; setters[i] ||= value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; dirty = true; }; return [slots[i], setters[i]]; },
    useRef(initial) { return hooks.useState(() => ({ current: initial }))[0]; },
    useMemo(fn, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = { deps, value: fn() }; return slots[i].value; },
    useCallback(fn, deps) { return hooks.useMemo(() => fn, deps); },
    useEffect(fn, deps) { const i = cursor++; if (!slots[i] || !same(slots[i].deps, deps)) { const old = slots[i]; slots[i] = { deps }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  const users = [{ id: 10, username: 'ayse', name: 'Ayşe' }, { id: 11, username: 'deniz', name: 'Deniz' }];
  const photos = [{ id: 'photo-a', uri: 'file:///a.jpg' }, { id: 'photo-b', uri: 'file:///b.jpg' }];
  const native = Object.fromEntries(['View', 'Text', 'TextInput', 'KeyboardAvoidingView', 'Pressable', 'TouchableOpacity', 'TouchableWithoutFeedback', 'ScrollView', 'Image', 'ActivityIndicator'].map(name => [name, name]));
  Object.assign(native, {
    Dimensions: { get: () => ({ width: 390, height: 844 }) }, Platform: { OS: 'ios' },
    StyleSheet: { create: value => value }, Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} },
    BackHandler: { addEventListener: () => ({ remove() {} }) },
    Animated: { Value: class { stopAnimation() {} setValue() {} } },
    FlatList: props => React.createElement('List', null, props.data.map(item => props.renderItem({ item }))),
  });
  const component = render => ({ __esModule: true, default: render });
  const mocks = {
    react: hooks, 'react-native': native,
    'expo-router': { useLocalSearchParams: () => ({ selected_assets: JSON.stringify(photos) }), router: { replace: route => routes.push(route) } },
    'expo-audio': { useAudioRecorder: () => ({}), IOSOutputFormat: {}, AudioQuality: {} },
    'expo-file-system/legacy': {}, 'expo-image-picker': {}, 'expo-document-picker': {},
    'expo-media-library/legacy': { getAssetInfoAsync: async () => ({}) },
    '@react-native-async-storage/async-storage': {}, '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', SafeAreaProvider: 'SafeAreaProvider' },
    '../components/SnakeLoader': { __esModule: true, default: 'ActivityIndicator' }, '../components/AppHeader': component(props => React.createElement('Header', null, props.rightContent)),
    '../components/AppModal': component(props => props.visible ? React.createElement('Modal', props, props.children) : null),
    '../components/MenuBottomSheet': component(() => null), '../components/SearchInput': component(() => null),
    '../components/media/MediaZoomView': component(() => null),
    '../src/theme/formInput': {}, '../src/theme/emptyState': {}, '../src/theme/header': {},
    '../src/theme/textPresets': { TEXT_PRESETS: [], DEFAULT_TEXT_PRESET: 'neo' },
    '../src/lib/bookNote': {}, '../src/lib/bookCoverBridge': { onCapturedBookCover: () => () => {} },
    '../src/lib/audioCompat': {}, '../src/lib/avatar': { getAvatarInitials: () => 'A' },
    '../src/lib/textPostLayout': { buildTextPostLayoutAppearance: () => ({}) },
    '../src/lib/photoSelection': { resolvePhotoWithTimeout: fn => fn(), resolvePhotoSelection: async (items, resolve) => ({ selected: await Promise.all(items.map(resolve)), failedCount: 0 }) },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => { if (onAlert) onAlert(args); else throw Error(JSON.stringify(args)); } } },
    '../src/lib/apiClient': { __esModule: true, default: { defaults: { baseURL: 'https://example.test/api' }, get: async url => ({ data: url === '/profile' ? { id: 1, ...profile } : users }) } },
    '../src/lib/anonymousPostDay': anonymousPostDay,
    '../src/lib/optimizeImageUpload': { optimizeImageForUpload: async file => file },
    '../src/lib/mediaUpload': {
      fileToBase64DataUri: async uri => `data:image/jpeg;base64,${uri}`,
      postWithMediaFallback: async ({ path, form, jsonFallback }) => {
        const json = await jsonFallback();
        published.push({ path, fields: form.fields, json });
        return { data: { id: 99, tags: JSON.parse(json.tags) } };
      },
    },
  };
  const code = ts.transpileModule(fs.readFileSync('app/post/create.jsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  class TestFormData { fields = []; append(...field) { this.fields.push(field); } }
  vm.runInThisContext('(function(require,module,exports,FormData){' + code + '\n})')(name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === 'react/jsx-runtime') return require(name);
    if (name.endsWith('.png')) return { uri: name };
    throw Error(`Unmocked boundary: ${name}`);
  }, module, module.exports, TestFormData);
  const expand = node => {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') return expand(node.type(node.props));
    return { type: node.type, props: node.props, children: expand(node.props.children) };
  };
  function render() { cursor = 0; dirty = false; tree = expand(module.exports.default()); effects.splice(0).forEach(fn => fn()); }
  function visit(node, predicate) { if (!node || typeof node !== 'object') return []; if (Array.isArray(node)) return node.flatMap(child => visit(child, predicate)); return [...(predicate(node) ? [node] : []), ...visit(node.children, predicate)]; }
  const find = predicate => visit(tree, predicate);
  const text = node => typeof node === 'string' || typeof node === 'number' ? String(node) : Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.children) : '';
  async function settle() { for (let i = 0; i < 8; i++) { await new Promise(resolve => setImmediate(resolve)); if (dirty) render(); } }
  async function press(label) { const node = find(n => n.props.onPress && (n.props.accessibilityLabel === label || text(n) === label))[0]; assert.ok(node, label); assert.ok(!node.props.disabled, label); await node.props.onPress(); await settle(); }
  async function tag(index, username) {
    const frames = find(n => n.type === 'Pressable' && n.props.onPress);
    assert.ok(frames[index]);
    await frames[index].props.onPress({ nativeEvent: { locationX: 100, locationY: 150 } }); await settle();
    const row = find(n => n.type === 'TouchableOpacity' && text(n).includes(`@${username}`))[0];
    assert.ok(row, username); await row.props.onPress(); await settle();
  }
  render();
  return { find, text: () => text(tree), press, tag, settle, published, routes };
}

test('one person: Bitti returns to the composer, reopening and back retain the tag, both upload formats retain it', async () => {
  const app = composer(); await app.settle();
  await app.press('Fotoğraflarda kişileri etiketle'); await app.tag(0, 'ayse');
  assert.ok(app.text().includes('@ayse'));
  await app.press('Etiketlemeyi bitir');
  assert.equal(app.find(n => n.type === 'Modal').length, 0);
  assert.ok(app.text().includes('1 kişi'));
  await app.press('Fotoğraflarda kişileri etiketle');
  assert.ok(app.text().includes('@ayse'));
  app.find(n => n.type === 'Modal')[0].props.onRequestClose(); await app.settle();
  await app.press('Gönderiyi paylaş');
  assert.equal(app.published.length, 1);
  const upload = app.published[0];
  assert.equal(upload.path, '/posts');
  assert.equal(upload.fields.find(([key]) => key === 'tags')[1], upload.json.tags);
  const tags = JSON.parse(upload.json.tags).user_tags;
  assert.equal(tags.length, 1); assert.equal(tags[0].user_id, '10');
  assert.equal(tags[0].asset_key, 'photo-a'); assert.equal(tags[0].asset_index, 0);
  assert.ok(tags[0].x > 0 && tags[0].y > 0);
  assert.deepEqual(app.routes, ['/']);
});

test('multiple people/photos: duplicate selection moves a tag, deletion and close preserve the remaining published tags', async () => {
  const app = composer(); await app.settle();
  await app.press('Fotoğraflarda kişileri etiketle');
  await app.tag(0, 'ayse'); await app.tag(0, 'deniz'); await app.tag(1, 'deniz'); await app.tag(0, 'ayse');
  assert.equal(app.find(n => n.props.onLongPress).length, 3);
  app.find(n => n.props.onLongPress && n.children.some?.(child => child?.type === 'Text' && child.children.join('') === '@ayse'))[0].props.onLongPress();
  await app.settle();
  assert.equal(app.find(n => n.props.onLongPress).length, 2);
  await app.press('Etiketleri koruyarak gönderiye dön');
  await app.press('Fotoğraflarda kişileri etiketle');
  assert.equal(app.find(n => n.props.onLongPress).length, 2);
  await app.press('Etiketlemeyi bitir'); await app.press('Gönderiyi paylaş');
  const tags = JSON.parse(app.published[0].json.tags).user_tags;
  assert.deepEqual(tags.map(tag => [tag.user_id, tag.asset_index]), [['11', 0], ['11', 1]]);
  assert.equal(app.published[0].fields.filter(([key]) => key === 'images[]').length, 2);
});

test('removing a photo drops its tags and updates the remaining photo index before publishing', async () => {
  const app = composer(); await app.settle();
  await app.press('Fotoğraflarda kişileri etiketle');
  await app.tag(0, 'ayse'); await app.tag(1, 'deniz');
  await app.press('Etiketlemeyi bitir');
  await app.press('Seçili fotoğraf 1, kaldır');
  await app.press('Fotoğraflarda kişileri etiketle');
  assert.ok(app.text().includes('@deniz'));
  assert.ok(!app.text().includes('@ayse'));
  await app.press('Etiketlemeyi bitir'); await app.press('Gönderiyi paylaş');
  const tags = JSON.parse(app.published[0].json.tags).user_tags;
  assert.equal(tags.length, 1);
  assert.equal(tags[0].asset_key, 'photo-b');
  assert.equal(tags[0].asset_index, 0);
});

for (const [answer, value] of [['Evet', '1'], ['Hayır', '0']]) {
  test(`premium on Friday: "${answer}" publishes once without a native modal`, async t => {
    at(t, FRIDAY);
    const app = composer({ is_premium: true }); await app.settle();
    await app.press('Gönderiyi paylaş');
    assert.equal(app.published.length, 0);
    assert.ok(app.text().includes('Rumuz ile paylaşmak ister misin?'));
    assert.equal(app.find(n => n.type === 'Modal').length, 0);
    await app.press(answer);
    assert.ok(!app.text().includes('Rumuz ile paylaşmak ister misin?'));
    assert.equal(app.published.length, 1);
    assert.equal(app.published[0].fields.find(([key]) => key === 'is_anonymous')[1], value);
    assert.deepEqual(app.routes, ['/']);
  });
}

test('premium on other days: nothing goes out before the person accepts sharing under their own name', async t => {
  at(t, MONDAY);
  const app = composer({ is_premium: true }); await app.settle();
  await app.press('Gönderiyi paylaş');
  assert.equal(app.published.length, 0);
  assert.ok(app.text().includes('Rumuz cuma günleri açık'));
  assert.ok(app.text().includes('kendi adınla görünür'));
  assert.ok(!app.text().includes('Rumuz ile paylaşmak ister misin?'));
  await app.press('Vazgeç');
  assert.equal(app.published.length, 0); assert.deepEqual(app.routes, []);
  assert.ok(!app.text().includes('Rumuz cuma günleri açık'));
  await app.press('Gönderiyi paylaş'); await app.press('Adımla paylaş');
  assert.equal(app.published.length, 1);
  assert.equal(app.published[0].fields.find(([key]) => key === 'is_anonymous')[1], '0');
  assert.equal(app.published[0].json.is_anonymous, 0);
});

test('"Evet" never turns into a post under the real name when midnight or the membership end passes meanwhile', async t => {
  const clock = at(t, '2027-01-01T20:59:00Z');
  const app = composer({ is_premium: true, premium_until: '2027-01-01T20:59:30Z' }); await app.settle();
  await app.press('Gönderiyi paylaş');
  clock.mock.mockImplementation(() => Date.parse('2027-01-01T21:00:10Z'));
  await app.press('Evet');
  assert.equal(app.published[0].fields.find(([key]) => key === 'is_anonymous')[1], '1');
});

test('members without premium share directly on every day', async t => {
  for (const day of [FRIDAY, MONDAY]) {
    const clock = at(t, day);
    const app = composer(); await app.settle();
    await app.press('Gönderiyi paylaş');
    assert.equal(app.published.length, 1);
    assert.equal(app.published[0].fields.find(([key]) => key === 'is_anonymous')[1], '0');
    clock.mock.restore();
  }
});

test('Friday follows Turkey time, not the phone or UTC', () => {
  const open = iso => anonymousPostDay.isAnonymousPostDay(Date.parse(iso));
  assert.deepEqual(['2026-12-31T20:59:59Z', '2026-12-31T21:00:00Z', '2027-01-01T20:59:59Z', '2027-01-01T21:00:00Z'].map(open), [false, true, true, false]);
});

test('tag editor supplies its own safe area inside the full-screen modal', async () => {
  const app = composer(); await app.settle();
  await app.press('Fotoğraflarda kişileri etiketle');
  assert.equal(app.find(n => n.type === 'SafeAreaProvider').length, 1);
});
