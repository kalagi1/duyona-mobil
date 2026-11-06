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
test('photo picker still sends selected photos and agenda context to the post composer', async () => {
  const interactions = [], routes = [], selections = [];
  const Touchable = p => { interactions.push(p); return React.createElement(RN.TouchableOpacity, p); };
  const Screen = load('app/post/select.jsx', {
    ...baseMocks,
    'react-native': { ...RN, TouchableOpacity: Touchable },
    'expo-router': { useLocalSearchParams: () => ({ agenda_id: '7', agenda_title: 'Gündem' }), router: { replace: r => routes.push(r), back() {} } },
    '../components/AppHeader': header,
    '../src/lib/feedback/store': { Alert: { alert() {} } },
    'expo-image-picker': { UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' }, launchImageLibraryAsync: async opts => { selections.push(opts); return { canceled: false, assets: [{ uri: 'file:///photo.jpg', assetId: 'photo' }] }; } },
  }).default;
  renderToStaticMarkup(React.createElement(Screen));
  await interactions.find(p => p.accessibilityLabel === 'Galeriden fotoğraf seç').onPress();
  assert.equal(selections[0].allowsMultipleSelection, true);
  assert.equal(routes[0].pathname, '/post/create');
  assert.equal(routes[0].params.agenda_id, '7');
  assert.equal(JSON.parse(routes[0].params.selected_assets)[0].uri, 'file:///photo.jpg');
});
