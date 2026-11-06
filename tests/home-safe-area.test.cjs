const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');

function load(file, mocks) {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    filename: file, babelrc: false, configFile: false,
    plugins: [...(file.endsWith('.tsx') ? [['@babel/plugin-transform-typescript', { isTSX: true }]] : []),
      ['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => {
    if (name in mocks) return mocks[name];
    if (name === 'react/jsx-runtime') return require(name);
    return new Proxy({ __esModule: true, default: 'Mock' }, { get: (obj, key) => key in obj ? obj[key] : () => null });
  }, mod, mod.exports);
  return mod.exports;
}
const shallowReact = { ...React, useState: init => [typeof init === 'function' ? init() : init, () => {}],
  useRef: init => ({ current: init }), useMemo: fn => fn(), useCallback: fn => fn, useEffect() {} };
function nodes(node, predicate, result = []) {
  if (Array.isArray(node)) { node.forEach(child => nodes(child, predicate, result)); return result; }
  if (!React.isValidElement(node)) return result;
  if (predicate(node)) result.push(node);
  nodes(node.props.children, predicate, result);
  return result;
}

test('home owns its safe top with the header outside explicitly bounded scrolling content', () => {
  for (const top of [0, 20, 47, 59]) {
    const Home = load('app/home/index.jsx', {
      react: shallowReact,
      'react-native': { ...RN, ScrollView: 'Scroll', View: 'View', AppState: { currentState: 'active' } },
      'expo-router': { useLocalSearchParams: () => ({}), usePathname: () => '/home', router: {} },
      'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top, bottom: 34 }) },
      '../src/lib/safeNavigation': { useNavigation: () => null, useFocusEffect() {} },
      '../src/hooks/useFeedHeaderScroll': { useFeedHeaderScroll: () => ({ style: { height: 52 }, onScroll() {} }) },
      '../src/hooks/useAppQueries': { useUserBlocksQuery: () => ({ data: [] }) },
      '../src/constants/heartMessages': { DEFAULT_HEART_MESSAGES: [] },
      '../src/theme/header': { HEADER_BUTTON_SHAPE: {} },
      '../src/lib/blockedUsers': { filterBlockedPosts: posts => posts },
      'react-native-gesture-handler': { State: {}, PinchGestureHandler: 'Pinch' },
    }).default;
    const embedded = Home({ embedded: true });
    const root = embedded.type(embedded.props);
    assert.equal(root.type, 'Safe');
    assert.deepEqual(root.props.edges, ['top']);
    const header = root.props.children.find(child => child?.type === 'View');
    const scrolls = nodes(root, n => n.type === 'Scroll' && typeof n.props.onScroll === 'function' && n.props.scrollEventThrottle === 16);
    assert.equal(scrolls.length, 1);
    assert.ok(header);
    assert.equal(nodes(scrolls[0], n => n === header).length, 0);
    assert.equal(RN.StyleSheet.flatten(header.props.style).flexShrink, 0);
    assert.equal(RN.StyleSheet.flatten(header.props.style).overflow, 'hidden');
    assert.equal(scrolls[0].props.contentInsetAdjustmentBehavior, 'never');
    assert.equal(scrolls[0].props.automaticallyAdjustContentInsets, false);
    assert.equal(scrolls[0].props.automaticallyAdjustsScrollIndicatorInsets, false);
    assert.equal(RN.StyleSheet.flatten(scrolls[0].props.style).overflow, 'hidden');
  }
});

test('tab switches do not change shared top padding; the rooms tab owns its safe top', () => {
  const Tabs = load('app/_pages/Tabs.tsx', {
    'expo-router': { useLocalSearchParams: () => ({}) },
    react: shallowReact, 'react-native': { ...RN, View: 'View' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe' },
    '@react-navigation/bottom-tabs': { createBottomTabNavigator: () => ({ Navigator: 'Tabs', Screen: 'Tab' }) },
  }).default;
  const root = Tabs();
  assert.deepEqual(root.props.edges, ['left', 'right']);
  const screens = nodes(root, n => n.type === 'Tab');
  const home = screens.find(n => n.props.name === 'Grid').props.children();
  assert.notEqual(home.props.children.type, 'Safe');
  const rooms = screens.find(n => n.props.name === 'Compass').props.children();
  assert.equal(rooms.props.children.type, 'Safe');
  assert.deepEqual(rooms.props.children.props.edges, ['top']);
});

function headerHarness() {
  const slots = [], effects = [], animations = [];
  let index = 0, focus, appListener, key = 'discover:for_you';
  class Value {
    constructor(value) { this.value = value; }
    stopAnimation() { animations.filter(a => a.value === this).forEach(a => { a.cancelled = true; }); }
    setValue(value) { this.value = value; }
    interpolate({ outputRange }) { return { read: () => outputRange[0] + this.value * (outputRange[1] - outputRange[0]) }; }
  }
  function memo(fn, deps) {
    const i = index++;
    if (!slots[i] || deps.some((dep, j) => dep !== slots[i].deps[j])) slots[i] = { value: fn(), deps };
    return slots[i].value;
  }
  const { useFeedHeaderScroll } = load('app/src/hooks/useFeedHeaderScroll.js', {
    react: {
      useState: fn => [memo(() => typeof fn === 'function' ? fn() : fn, []), () => {}],
      useRef: value => memo(() => ({ current: value }), []), useCallback: (fn, deps) => memo(() => fn, deps),
      useEffect: (fn, deps) => {
        const i = index++;
        if (!slots[i] || deps.some((dep, j) => dep !== slots[i].deps[j])) {
          slots[i]?.cleanup?.(); effects.push(() => { slots[i] = { deps, cleanup: fn() }; });
        }
      },
    },
    'react-native': { AppState: { currentState: 'active', addEventListener: (event, fn) => {
      appListener = fn; return { remove: () => { appListener = null; } };
    } }, Animated: { Value, timing: (value, config) => ({ start() { animations.push({ value, target: config.toValue }); } }) } },
    '../lib/safeNavigation': { useFocusEffect: fn => { focus = fn; } },
    '../lib/feedHeaderScroll': requireLib(),
  });
  function requireLib() {
    return load('app/src/lib/feedHeaderScroll.js', {});
  }
  let result;
  function render(nextKey = key) { key = nextKey; index = 0; result = useFeedHeaderScroll(key); effects.splice(0).forEach(fn => fn()); return result; }
  render();
  return {
    render, focus: () => focus(), resume: () => { appListener('background'); appListener('active'); },
    scroll: y => result.onScroll({ contentOffset: { y }, contentSize: { height: 2400 }, layoutMeasurement: { height: 800 } }),
    flush: () => animations.splice(0).forEach(a => { if (!a.cancelled) a.value.setValue(a.target); }),
    height: () => result.style.height.read(),
    unmount: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}

test('fast scrolling and iOS bounce keep the header within its own 0–52 point slot', () => {
  const h = headerHarness();
  const leave = h.focus();
  for (const y of [100, 800, 790, 1500, 1800, 1610, 1600, -80, 0, 900]) {
    h.scroll(y); h.flush();
    assert.ok(h.height() >= 0 && h.height() <= 52);
  }
  leave(); h.unmount();
});

test('tab changes, back navigation, foreground and reopening restore the header and cancel stale animation', () => {
  const h = headerHarness();
  let leave = h.focus();
  h.scroll(500); // Leave an animation unfinished, as during a rapid tab switch.
  h.render('discover:agenda'); h.flush();
  assert.equal(h.height(), 52);
  h.scroll(600); h.flush(); assert.equal(h.height(), 0);
  leave(); leave = h.focus(); h.flush(); assert.equal(h.height(), 52);
  h.scroll(400); h.resume(); h.flush(); assert.equal(h.height(), 52);
  leave(); h.unmount();
  const reopened = headerHarness();
  assert.equal(reopened.height(), 52);
  reopened.unmount();
});
