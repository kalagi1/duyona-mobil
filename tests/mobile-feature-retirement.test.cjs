/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
function files(dir) {
  return fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
}
function load(file, mocks) {
  const { code } = babel.transformSync(fs.readFileSync(path.join(root, file), 'utf8'), {
    filename: file, babelrc: false, configFile: false,
    plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const module = { exports: {} };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(n => n in mocks ? mocks[n] : require(n), module, module.exports);
  return module.exports;
}
const header = p => React.createElement('header', null, p.title);
const baseMocks = {
  react: React,
  'react-native': RN,
  '@expo/vector-icons': { Ionicons: () => null, MaterialIcons: () => null },
  '@react-native-async-storage/async-storage': {},
  'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
};
test('mobile source has no retired imports, routes, endpoints or local native modules', () => {
  for (const name of ['Story', 'looklive', 'modules/stories/next', 'modules/duyona-story-video', 'app/post/hikaye.jsx', 'app/post/story-camera.jsx', 'app/profile/story-drafts.jsx']) assert.equal(fs.existsSync(path.join(root, name)), false, name);
  const retired = /(?:^|\/)(?:Story|looklive|stories|story|story-camera|story-drafts|hikaye)(?:\/|$)|duyona-story-video/;
  for (const file of [...files('app'), ...files('mockup/src')].filter(f => /\.[jt]sx?$/.test(f))) {
    const ast = parser.parse(fs.readFileSync(path.join(root, file), 'utf8'), { sourceType: 'module', plugins: ['jsx', 'typescript'] });
    traverse(ast, {
      ImportDeclaration(p) { if (p.node.source.value.includes('modules/stories/')) { assert.doesNotMatch(p.node.source.value, /\/next\//); return; } assert.equal(retired.test(p.node.source.value), false, `${file}: ${p.node.source.value}`); },
      StringLiteral(p) { if (p.node.value.startsWith('/') && !['/story', '/story/editor', '/story/gallery', '/story/viewer', '/story/drafts', '/story/archive'].includes(p.node.value)) assert.equal(retired.test(p.node.value), false, `${file}: ${p.node.value}`); },
      TemplateLiteral(p) { for (const q of p.node.quasis) assert.equal(/^\/stories(?:\/|$)/.test(q.value.raw), false, file); },
    });
  }
});
test('share menu preserves all six remaining creation actions and hides itself on login', () => {
  const render = pathname => {
    let index = 0;
    const Screen = load('app/components/GlobalCreateButton.jsx', {
      ...baseMocks,
      react: { ...React, useState: initial => [index++ === 2 ? true : initial, () => {}] },
      'react-native': { ...RN, Keyboard: { isVisible: () => false }, useWindowDimensions: () => ({ width: 390, height: 844 }) },
      'expo-router': { usePathname: () => pathname, router: {} },
      './AppModal': p => p.visible ? p.children : null,
      '../src/lib/floatingNavigationLayout': { floatingNavigationLayout: () => ({ buttonBottom: 90 }) },
    }).default;
    return renderToStaticMarkup(React.createElement(Screen));
  };
  const html = render('/home');
  for (const label of ['Gönderi Oluştur', 'Düşünce Paylaş', 'Ses Paylaş', 'Video Paylaş', 'Şiir Paylaş', 'Kitap Notu']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /Hikaye|Story/);
  assert.equal(render('/login'), '');
  assert.equal(render('/story'), '');
  assert.equal(render('/story/editor'), '');
  assert.equal(render('/story/gallery'), '');
});
function mountPhotoGrid(result, { strict = false, canGoBack = true } = {}) {
  const effects = [], routes = [], selections = [], states = [];
  let back = 0;
  const Screen = load('app/post/select.jsx', {
    ...baseMocks,
    react: { ...React, useRef: current => ({ current }), useState: initial => [initial, value => states.push(value)], useCallback: fn => fn, useEffect: fn => effects.push(fn) },
    'expo-router': { useLocalSearchParams: () => ({ agenda_id: '7', agenda_title: 'Gündem' }), router: { replace: r => routes.push(r), canGoBack: () => canGoBack, back: () => back++ } },
    '../components/SnakeLoader': { __esModule: true, default: 'ActivityIndicator' }, '../components/AppHeader': header,
    'expo-image-picker': { UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' }, UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' }, launchImageLibraryAsync: async opts => { selections.push(opts); return await result; } },
  }).default;
  const tree = Screen();
  let cleanups = effects.map(fn => fn());
  if (strict) { cleanups.forEach(fn => fn()); cleanups = effects.map(fn => fn()); }
  return { tree, routes, selections, states, back: () => back, unmount: () => cleanups.forEach(fn => fn()), settle: () => new Promise(resolve => setTimeout(resolve, 15)) };
}
test('photo grid opens automatically once and forwards a single photo and agenda context', async () => {
  const app = mountPhotoGrid({ canceled: false, assets: [{ uri: 'file:///photo.jpg', assetId: 'photo' }] }, { strict: true });
  await app.settle();
  assert.equal(app.selections.length, 1);
  assert.equal(app.selections[0].presentationStyle, 'fullScreen');
  assert.equal(app.selections[0].allowsMultipleSelection, true);
  assert.equal(app.routes[0].pathname, '/post/create');
  assert.equal(app.routes[0].params.agenda_id, '7');
  assert.equal(JSON.parse(app.routes[0].params.selected_assets)[0].uri, 'file:///photo.jpg');
  app.unmount();
});
test('multiple grid selections retain user order in the editor', async () => {
  const app = mountPhotoGrid({ canceled: false, assets: ['c','a','b'].map(id => ({ assetId: id, uri: `file:///${id}.jpg` })) });
  await app.settle();assert.equal(app.selections[0].orderedSelection, true);
  assert.deepEqual(JSON.parse(app.routes[0].params.selected_assets).map(a => a.id), ['c','a','b']);app.unmount();
});
test('canceling the photo grid returns instead of reopening or entering an empty editor', async () => {
  const app = mountPhotoGrid({ canceled: true });await app.settle();
  assert.equal(app.back(), 1);assert.deepEqual(app.routes, []);assert.equal(app.selections.length, 1);app.unmount();
  const direct = mountPhotoGrid({ canceled: true }, { canGoBack: false });await direct.settle();assert.deepEqual(direct.routes, ['/home']);direct.unmount();
});
test('leaving while native selection is pending never redirects from the new screen', async () => {
  let finish;const app=mountPhotoGrid(new Promise(resolve=>{finish=resolve;}));await app.settle();app.unmount();
  const updates=app.states.length;finish({canceled:false,assets:[{uri:'file:///a.jpg'}]});await app.settle();
  assert.deepEqual(app.routes,[]);assert.equal(app.states.length,updates);
});
