const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const fs = require('node:fs');
const { createRenderer } = require('./helpers/feed-render.cjs');

function service() {
  const handlers = new Map(), requests = [], events = [];
  let userId = '1', fail = false;
  const r = createRenderer(390, 'Açık', {
    'react-native': { DeviceEventEmitter: { addListener: (name, fn) => { handlers.set(name, fn); return { remove: () => handlers.delete(name) }; }, emit: (name, data) => { events.push(data); handlers.get(name)?.(data); } } },
    '@react-native-async-storage/async-storage': { getItem: async () => JSON.stringify({ id: userId }) },
    '../lib/apiClient': { __esModule: true, default: {
      get: async (url, options) => {
        requests.push([url, options.params]); const page = options.params.page;
        return { data: { items: [{ id: page, name: 'Aynı İsim', is_favorite: page === 2 }], meta: { current_page: page, last_page: 2, account_id: userId } } };
      },
      put: async url => { if (fail) throw Error('offline'); return { data: { manager_id: url.split('/')[2], is_favorite: true, account_id: userId } }; },
      delete: async url => ({ data: { manager_id: url.split('/')[2], is_favorite: false, account_id: userId } }),
    } },
  });
  return { ...r.load('app/src/services/favoriteManagers.js'), requests, events, setUser: id => { userId = id; }, fail: () => { fail = true; }, emit: data => handlers.get('duyona:favorite-managers-changed')?.(data) };
}
test('directory follows every page and identifies same-name people by ID', async () => {
  const r = service(); const users = await r.fetchRoomManagers();
  assert.deepEqual(users.map(user => user.id), [1, 2]);
  assert.deepEqual(r.requests.map(request => request[1].page), [1, 2]);
  assert.deepEqual(await r.fetchFavoriteManagerIds(), ['2']);
  assert.equal(r.requests.at(-1)[1].favorites_only, 1);
  assert.equal(r.managerIdentity({ roomUser: { id: 2 } }, {}), '2');
  assert.equal(r.managerIdentity({ displayName: 'Aynı İsim' }, {}), '');
});
test('save/remove publish confirmed preferences only and stale events cannot cross accounts', async () => {
  const r = service(), updates = [];
  const unsubscribe = r.subscribeFavoriteManagers(event => updates.push(event));
  await r.setManagerFavorite(2, true); await Promise.resolve();
  assert.equal(updates.at(-1).is_favorite, true);
  await r.setManagerFavorite(2, false); await Promise.resolve();
  assert.equal(updates.at(-1).is_favorite, false);
  r.setUser('3'); await r.emit({ account_id: '1', manager_id: 2, is_favorite: true });
  assert.equal(updates.length, 2);
  r.fail(); await assert.rejects(r.setManagerFavorite(2, true), /offline/);
  assert.equal(r.events.length, 2);
  unsubscribe();
});

function screen() {
  const names = [...fs.readFileSync('app/profile/favorite-managers.jsx', 'utf8').matchAll(/const \[(\w+),\s*\w+\] = useState\(/g)].map(match => match[1]);
  const state = {}, refs = [], mutations = [], alerts = [], routes = [];
  let slot = 0, refSlot = 0, focus, fail = false;
  const users = [
    { id: 1, name: 'Işık Yılmaz', username: 'isik1', profile_image: 'https://example.test/photo.jpg', is_favorite: false },
    { id: 2, name: 'Aynı İsim', username: 'ayni1', is_favorite: true },
    { id: 3, name: 'Aynı İsim', username: 'ayni2', is_favorite: false },
  ];
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState(initial) { const key = names[slot++]; if (!(key in state)) state[key] = initial; return [state[key], value => { state[key] = typeof value === 'function' ? value(state[key]) : value; }]; },
      useMemo: fn => fn(), useCallback: fn => fn, useEffect() {}, useRef: initial => { const index = refSlot++; return refs[index] || (refs[index] = { current: initial }); },
    },
    'react-native': { ...RN, FlatList: 'List' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ bottom: 34 }) },
    'expo-router': { router: { push: route => routes.push(route) } },
    '../src/lib/safeNavigation': { useFocusEffect: fn => { focus = fn; } },
    '../components/AppHeader': { __esModule: true, default: 'Header' },
    '../components/SearchInput': { __esModule: true, default: 'Search' },
    '../components/AvatarWithFallback': { __esModule: true, default: 'Avatar' },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../src/services/favoriteManagers': {
      fetchRoomManagers: async () => users, subscribeFavoriteManagers: () => () => {},
      setManagerFavorite: async (id, favorite) => { mutations.push([id, favorite]); if (fail) throw Error('offline'); return { manager_id: id, is_favorite: favorite }; },
    },
  });
  const Screen = r.load('app/profile/favorite-managers.jsx').default;
  function nodes(node, result = []) { if (Array.isArray(node)) { node.forEach(child => nodes(child, result)); return result; } if (!React.isValidElement(node)) return result; result.push(node); nodes(node.props.children, result); return result; }
  function render() { slot = 0; refSlot = 0; return nodes(Screen()); }
  return { state, render, mutations, alerts, routes, nodes, focus: async () => { render(); focus(); for(let i=0;i<5;i++) await Promise.resolve(); }, fail: () => { fail = true; } };
}
test('screen loads all managers, searches Turkish names/usernames and filters favorites', async () => {
  const r = screen(); await r.focus();
  const list = () => r.render().find(node => node.type === 'List');
  assert.equal(list().props.data.length, 3);
  r.render().find(node => node.type === 'Search').props.onChangeText('IŞIK');
  assert.deepEqual(list().props.data.map(user => user.id), [1]);
  r.state.query = 'ayni2'; assert.deepEqual(list().props.data.map(user => user.id), [3]);
  r.state.query = '';
  r.render().find(node => node.props.accessibilityRole === 'tab' && node.props.children.some(child => child?.props?.children === 'Favoriler (1)')).props.onPress();
  assert.deepEqual(list().props.data.map(user => user.id), [2]);
  r.state.onlyFavorites = false;
  const row = r.nodes(list().props.renderItem({ item: r.state.items[0] }));
  assert.equal(row.find(node => node.type === 'Avatar').props.uri, 'https://example.test/photo.jpg');
  row.find(node => node.props.accessibilityRole === 'button').props.onPress();
  assert.equal(r.routes[0].params.id, '1');
});
test('add/remove control updates only the chosen ID and reports save failures', async () => {
  const r = screen(); await r.focus();
  const row = id => { const list = r.render().find(node => node.type === 'List'); return r.nodes(list.props.renderItem({ item: r.state.items.find(user => user.id === id) })); };
  await row(3).find(node => node.props.accessibilityRole === 'checkbox').props.onPress();
  assert.equal(r.state.items[2].is_favorite, true); assert.equal(r.state.items[1].is_favorite, true);
  await row(2).find(node => node.props.accessibilityRole === 'checkbox').props.onPress();
  assert.equal(r.state.items[1].is_favorite, false); assert.equal(r.state.items[2].is_favorite, true);
  r.fail(); await row(1).find(node => node.props.accessibilityRole === 'checkbox').props.onPress();
  assert.equal(r.state.items[0].is_favorite, false); assert.equal(r.alerts.length, 1);
});
