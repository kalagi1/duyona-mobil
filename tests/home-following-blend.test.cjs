// Ana sayfanin gercek kodu, sahte sunucu yanitlariyla: Kesfet aralarina takip edilenler nasil giriyor.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');

// Animasyonlar bu testlerin konusu degil; kareler hic ilerlemez.
globalThis.requestAnimationFrame ??= () => 0;
globalThis.cancelAnimationFrame ??= () => {};

function load(file, mocks) {
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
    filename: file, babelrc: false, configFile: false,
    plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
  });
  const mod = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => {
    if (name in mocks) return mocks[name];
    if (name === 'react/jsx-runtime') return require(name);
    return new Proxy({ __esModule: true, default: 'Mock' }, { get: (obj, key) => key in obj ? obj[key] : () => null });
  }, mod, mod.exports);
  return mod.exports;
}
const blocked = load('app/src/lib/blockedUsers.js', {});
const blend = load('app/src/lib/followingBlend.js', { './blockedUsers.js': blocked });

function nodes(node, predicate, result = []) {
  if (Array.isArray(node)) { node.forEach(child => nodes(child, predicate, result)); return result; }
  if (!React.isValidElement(node)) return result;
  if (predicate(node)) result.push(node);
  nodes(node.props.children, predicate, result);
  return result;
}
const settle = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));
const post = (id, person, extra = {}) => ({ id, caption: `g${id}`, user_id: person, user: { id: person, name: `k${person}` }, created_at: new Date(Date.now() - id * 1000).toISOString(), ...extra });

// Durumu ve etkileri gercekten calistiran kucuk React taklidi.
function openHome({ server, storage = {}, blocks = [] }) {
  const slots = []; let index = 0, dirty = false, effects = [];
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const memo = (make, deps) => { const i = index++; if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = { value: make(), deps }; return slots[i].value; };
  const react = {
    ...React,
    useState: initial => {
      const i = index++;
      if (!slots[i]) {
        const slot = slots[i] = { value: typeof initial === 'function' ? initial() : initial };
        slot.set = next => { const value = typeof next === 'function' ? next(slot.value) : next; if (!Object.is(value, slot.value)) { slot.value = value; dirty = true; } };
      }
      return [slots[i].value, slots[i].set];
    },
    useRef: initial => memo(() => ({ current: initial }), []),
    useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps),
    useEffect: (fn, deps) => { const i = index++; if (!slots[i] || !deps || !same(slots[i].deps, deps)) effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); },
  };
  const calls = [];
  const store = { user: JSON.stringify({ id: 1 }), ...storage };
  const AsyncStorage = { getItem: async key => store[key] ?? null, setItem: async (key, value) => { store[key] = value; }, removeItem: async key => { delete store[key]; }, multiGet: async keys => keys.map(key => [key, store[key] ?? null]) };
  const noBlocks = blocks;
  const module = load('app/home/index.jsx', {
    react, 'react-native': { ...RN, ScrollView: 'Scroll', View: 'View', AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } },
    '../src/lib/floatingNavigationLayout': load('app/src/lib/floatingNavigationLayout.js', {}),
    '../src/lib/blockedUsers': blocked, '../src/lib/followingBlend': blend,
    '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
    '../src/lib/apiClient': { __esModule: true, default: { get: (url, options = {}) => {
      if (url !== '/posts') return new Promise(() => {});
      calls.push(options.params); return server(options.params);
    } } },
    '../src/lib/queryClient': { queryClient: { fetchQuery: async () => ({ id: 1, role: 'user', name: 'Ben' }) } },
    '../components/FeedPostCard': { __esModule: true, default: 'Card' },
    '../components/ProfilePostTabs': { __esModule: true, default: 'FeedTabs' },
    'expo-router': { useLocalSearchParams: () => ({}), usePathname: () => '/', router: { push() {}, replace() {} } },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 0, bottom: 34 }) },
    '../src/lib/safeNavigation': { useNavigation: () => null, useFocusEffect() {} },
    '../src/hooks/useAppQueries': { useUserBlocksQuery: () => ({ data: noBlocks }) },
    '../src/services/notificationSync': { notificationSnapshot: () => ({ unreadCount: 0 }), refreshNotifications: async () => {}, subscribeNotifications: () => () => {} },
    '../src/services/reposts': { subscribeReposts: () => () => {} },
    '../src/services/directMessages': { fetchConversationRequests: async () => [], fetchConversations: async () => [], fetchCurrentUser: async () => ({ id: 1 }), fetchUnreadSummary: async () => ({}) },
    '../src/services/ablyClient': { getAblyClient: async () => null },
    '../src/services/appData': { fetchAgendas: async () => [] },
    'expo-audio': { createAudioPlayer: () => ({}), setAudioModeAsync: async () => {} },
    'expo-file-system': {},
    '../src/constants/heartMessages': { DEFAULT_HEART_MESSAGES: [] },
    '../src/theme/header': { HEADER_BUTTON_SHAPE: {} },
    'react-native-gesture-handler': { State: {}, PinchGestureHandler: 'Pinch' },
  });
  const wrapper = module.default({ embedded: true });
  let root;
  const render = () => {
    for (let turn = 0; turn < 30; turn += 1) {
      dirty = false; index = 0; root = wrapper.type(wrapper.props);
      const queue = effects; effects = []; queue.forEach(run => run());
      if (!dirty) return;
    }
    throw new Error('Ekran surekli yeniden ciziliyor');
  };
  const flush = async (ms = 0) => { await settle(ms); for (let i = 0; i < 4; i += 1) { render(); await settle(); } render(); };
  const cards = () => nodes(root, node => node.type === 'Card');
  const scroll = () => nodes(root, node => node.type === 'Scroll' && typeof node.props.onScroll === 'function' && node.props.scrollEventThrottle === 16)[0];
  render();
  return {
    flush, calls, store, cards,
    ids: () => cards().map(card => card.props.post.id),
    followed: () => cards().filter(card => card.props.post.from_following).map(card => card.props.post.id),
    // 400 boyunda kartlar, 800 boyunda ekran.
    layout: () => cards().forEach((card, i) => card.props.onLayout({ nativeEvent: { layout: { x: 0, y: i * 400, width: 390, height: 400 } } })),
    scrollTo: y => scroll().props.onScroll({ nativeEvent: { contentOffset: { y }, layoutMeasurement: { height: 800 }, contentSize: { height: 1e6 } } }),
    toEnd: () => scroll().props.onScroll({ nativeEvent: { contentOffset: { y: 1e5 }, layoutMeasurement: { height: 800 }, contentSize: { height: 1e5 + 800 } } }),
    refresh: () => scroll().props.refreshControl.props.onRefresh(),
    tab: key => nodes(root, node => node.type === 'FeedTabs')[0].props.onChange(key),
  };
}
const answer = (items, more = false) => ({ data: { items, meta: { has_more: more } } });
const discoverPage = page => Array.from({ length: 10 }, (_, i) => post(page * 100 + i, 900 + i));
const followedPosts = () => [post(50, 1), post(51, 5), post(52, 5), post(53, 6), post(54, 7, { is_anonymous: true, user: { id: null, name: 'Anonim' } }), post(55, 8), post(56, 9)];
const normal = async params => params.feed_scope === 'for_you' ? answer(followedPosts()) : answer(discoverPage(params.page), params.page < 3);

test('Keşfet mixes in followed people sparsely, on the first and on later pages', async () => {
  const home = openHome({ server: normal });
  await home.flush();
  assert.deepEqual(home.ids(), [100, 101, 102, 51, 103, 104, 105, 106, 107, 53, 108, 109]);
  const first = home.ids();
  home.toEnd(); await home.flush();
  assert.deepEqual(home.ids().slice(0, first.length), first);
  assert.deepEqual(home.followed(), [51, 53, 52, 55]);
  assert.equal(home.calls.filter(call => call.feed_scope === 'for_you').length, 1, 'later pages need no extra request');
});

test('a followed post that was on screen is not brought back after refreshing; unseen ones are', async () => {
  const home = openHome({ server: normal });
  await home.flush(); home.layout();
  home.scrollTo(0); assert.equal(home.store['home_following_seen_v1:1'], undefined, 'the 4th card is still below the screen');
  home.scrollTo(900);
  assert.deepEqual(JSON.parse(home.store['home_following_seen_v1:1']), ['51']);
  home.refresh(); await home.flush();
  assert.deepEqual(home.followed(), [52, 53]);
  const reopened = openHome({ server: normal, storage: home.store });
  await reopened.flush();
  assert.deepEqual(reopened.followed(), [52, 53], 'remembered after the app is closed');
});

test('posts read under Senin İçin do not come back in Keşfet, and that tab itself stays unchanged', async () => {
  const home = openHome({ server: normal });
  await home.flush();
  home.tab('for_you'); await home.flush();
  assert.deepEqual(home.ids(), followedPosts().map(item => item.id));
  assert.deepEqual(home.followed(), []);
  home.layout(); home.scrollTo(400);
  home.tab('discover'); await home.flush();
  assert.deepEqual(home.followed(), [53, 55]);
});

test('Keşfet opens as before when the followed posts fail or are slow', async () => {
  const failing = openHome({ server: params => params.feed_scope === 'for_you' ? Promise.reject(new Error('500')) : normal(params) });
  await failing.flush();
  assert.deepEqual(failing.ids(), discoverPage(1).map(item => item.id));
  const slow = openHome({ server: params => params.feed_scope === 'for_you' ? new Promise(() => {}) : normal(params) });
  await slow.flush(850);
  assert.deepEqual(slow.ids(), discoverPage(1).map(item => item.id));
});

test('a late Keşfet answer does not overwrite the tab the person moved to', async () => {
  let release;
  const home = openHome({ server: params => params.feed_scope === 'discover' ? new Promise(resolve => { release = () => resolve(answer(discoverPage(1))); }) : normal(params) });
  await home.flush();
  home.tab('for_you'); await home.flush();
  release(); await home.flush();
  assert.deepEqual(home.ids(), followedPosts().map(item => item.id));
});

test('blocked people are not brought in', async () => {
  const home = openHome({ server: normal, blocks: [{ blocked_user_id: 5, blocked_user: { id: 5 }, id: 5 }] });
  await home.flush();
  assert.deepEqual(home.followed(), [53, 55]);
});
