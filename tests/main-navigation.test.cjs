const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function harness() {
  let dimensions = { width: 390, height: 844 }, insets = { top: 47, bottom: 34, left: 0, right: 0 }, params = {};
  const effects = [], navigated = [], events = [], stateUpdates = [], cache = new Map();
  let requestRef;
  const hooks = { ...React, useRef: initial => requestRef ||= { current: initial }, useState: initial => [typeof initial === 'function' ? initial() : initial, value => stateUpdates.push(value)], useEffect: fn => effects.push(fn), useMemo: fn => fn() };
  const native = {
    View: 'View', Text: 'Text', Image: 'Image', TouchableOpacity: 'Button', StatusBar: 'StatusBar', Platform: { OS: 'ios' },
    useWindowDimensions: () => dimensions, StyleSheet: { create: value => value },
    Animated: { View: 'AnimatedView', Value: class { constructor(value) { this.value = value; } interpolate() { return this.value; } }, timing: () => ({ start() {}, stop() {} }) },
  };
  const mocks = {
    react: hooks, 'react-native': native,
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets, SafeAreaView: 'Safe' },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'expo-router': { Redirect: 'Redirect', useLocalSearchParams: () => params },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    '@react-navigation/bottom-tabs': { createBottomTabNavigator: () => ({ Navigator: 'Navigator', Screen: 'Screen' }) },
    '@tanstack/react-query': { useQuery: () => ({ data: { id: 1 }, isPending: false }) },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem: async () => null } },
    '../src/services/queryOptions': { profileQueryOptions: () => ({}) }, '../src/lib/mediaUrl': { resolveMediaUrl: () => null },
  };
  function evaluate(source, file, extra = {}) {
    const code = ts.transpileModule(source, { fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const mod = { exports: {} };
    vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => {
      if (Object.hasOwn(extra, name)) return extra[name];
      if (Object.hasOwn(mocks, name)) return mocks[name];
      if (name === 'react/jsx-runtime') return require(name);
      if (name.endsWith('/floatingNavigationLayout') || name.endsWith('/FloatingPillNav')) return load(path.resolve(path.dirname(file), name + (name.endsWith('FloatingPillNav') ? '.tsx' : '.js')));
      return { __esModule: true, default: () => null };
    }, mod, mod.exports);
    return mod.exports;
  }
  function load(file) { file = path.resolve(file); if (!cache.has(file)) cache.set(file, evaluate(fs.readFileSync(file, 'utf8'), file)); return cache.get(file); }
  const expand = node => !node || typeof node !== 'object' ? node : Array.isArray(node) ? node.map(expand) : typeof node.type === 'function' ? expand(node.type(node.props)) : { ...node, children: expand(node.props.children) };
  const find = (node, predicate) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(child => find(child, predicate)) : [...(predicate(node) ? [node] : []), ...find(node.children, predicate)];
  const navigation = { navigate: (...args) => navigated.push(args), emit: event => { events.push(event); return { defaultPrevented: false }; } };
  return { load, evaluate, expand, find, navigation, navigated, effects, events, stateUpdates,
    params: value => { params = value; }, geometry: (size, safe) => { dimensions = size; insets = safe; } };
}

test('main destinations enter the tab shell; repeated requests have distinct identities and preserve incoming parameters', () => {
  const h = harness(); h.params({ story_id: '12', frequency: 'daily' });
  const Redirect = h.load('app/components/MainTabRedirect.tsx').default;
  const first = Redirect({ tab: 'Messages' }).props.href;
  const second = Redirect({ tab: 'Messages' }).props.href;
  assert.equal(first.pathname, '/'); assert.equal(first.params.main_tab, 'Messages');
  assert.equal(first.params.story_id, '12'); assert.equal(first.params.frequency, 'daily');
  assert.notEqual(first.params.main_tab_request, second.params.main_tab_request);
  for (const [file, tab] of [['app/home/index.jsx', 'Grid'], ['app/messages/index.jsx', 'Messages'], ['app/discover/index.jsx', 'Discover']]) {
    const source = fs.readFileSync(file, 'utf8');
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
    const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword));
    const name = declaration.name.text;
    const wrapper = h.evaluate(`const MainTabRedirect = 'Redirect'; const ${name}Content = 'Content';\n` + declaration.getText(ast), file).default;
    assert.equal(wrapper().props.tab, tab); assert.equal(wrapper({ embedded: true }).type, 'Content');
  }
});

test('tab bar remains present for every selected tab, stale hiding styles and foreground redraws', () => {
  const h = harness();
  const { CustomTabBar } = h.load('app/_pages/Tabs.tsx');
  const routes = ['Grid', 'Discover', 'Compass', 'Messages', 'Profile'].map(name => ({ name, key: name }));
  for (const index of [0, 3, 2, 4, 0, 4, 3]) {
    const tree = h.expand(CustomTabBar({ state: { routes, index }, descriptors: Object.fromEntries(routes.map(r => [r.key, { options: { tabBarStyle: { display: 'none' } } }])), navigation: h.navigation }));
    assert.equal(h.find(tree, n => n.props.testID === 'main-bottom-navigation').length, 1);
    const buttons = h.find(tree, n => n.props.accessibilityRole === 'tab');
    assert.equal(buttons.length, 5); assert.equal(buttons[index].props.accessibilityState.selected, true);
    buttons[(index + 1) % 5].props.onPress();
  }
  assert.equal(h.navigated.length, 7);
  h.params({ main_tab: 'Messages', main_tab_request: 'return-from-fullscreen' });
  CustomTabBar({ state: { routes, index: 0 }, navigation: h.navigation });
  // The route request selects a tab without rebuilding the navigator on resume.
  h.effects.at(-2)();
  assert.equal(h.navigated.at(-1)[0], 'Messages');
  const count = h.navigated.length;
  CustomTabBar({ state: { routes, index: 4 }, navigation: { ...h.navigation } });
  h.effects.at(-2)();
  assert.equal(h.navigated.length, count, 'a subsequent tab switch must not replay the consumed route request');
});

test('live window and safe-area changes keep the bar above the home indicator and content layers', () => {
  const h = harness(); const { FloatingPillNav } = h.load('app/components/FloatingPillNav.tsx');
  for (const [width, height, bottom, side] of [[320, 568, 0, 0], [390, 844, 34, 0], [430, 932, 48, 0], [844, 390, 21, 59], [768, 1024, 20, 0]]) {
    h.geometry({ width, height }, { top: 0, bottom, left: side, right: side });
    const tree = FloatingPillNav({ tabs: [], activeKey: 'Grid', onTabPress() {} });
    const style = Object.assign({}, ...tree.props.style);
    assert.equal(style.position, 'absolute'); assert.ok(style.bottom > bottom);
    assert.ok(style.left >= side && style.right >= side); assert.ok(style.zIndex > 0); assert.ok(style.elevation > 0);
    assert.ok(style.bottom + 64 < height);
  }
});

test('the profile tab opens the profile on tap and the account selector on long press', () => {
  const h = harness();
  const { CustomTabBar } = h.load('app/_pages/Tabs.tsx');
  const routes = ['Grid', 'Profile'].map(name => ({ name, key: name }));
  const tree = h.expand(CustomTabBar({ state: { routes, index: 0 }, navigation: h.navigation }));
  const [home, profile] = h.find(tree, node => node.props.accessibilityRole === 'tab');
  profile.props.onPress();
  assert.equal(h.navigated[0][0], 'Profile');
  assert.deepEqual(h.stateUpdates, []);
  profile.props.onLongPress();
  assert.equal(h.navigated.length, 1);
  assert.deepEqual(h.stateUpdates, [true]);
  assert.equal(home.props.onLongPress, undefined);
});
