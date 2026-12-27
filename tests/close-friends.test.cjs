const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const { StyleSheet } = require('react-native-web');

function setup({ fail = false } = {}) {
  const ada = { id: 1, name: 'Ada', username: 'ada', profile_image: 'profiles/ada.jpg' };
  const deniz = { id: 2, name: 'Deniz', username: 'deniz' };
  let records = [ada], cursor = 0, tree;
  const slots = [], effects = [], calls = [], profiles = [], alerts = [];
  const mocks = {
    '../src/theme/settings': require('./helpers/feed-render.cjs').createRenderer().load('app/src/theme/settings.js'),
    '../src/lib/settingsNavigation': require('./helpers/feed-render.cjs').createRenderer().load('app/src/lib/settingsNavigation.js'),
    react: { ...React, useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => slots[i] = typeof value === 'function' ? value(slots[i]) : value]; }, useCallback: fn => fn, useMemo: fn => fn() },
    'react-native': { StyleSheet, View: 'View', Text: 'Text', TouchableOpacity: 'Button', ScrollView: 'Scroll', ActivityIndicator: 'Spinner', RefreshControl: 'Refresh' },
    '../src/lib/safeNavigation': { useFocusEffect: fn => effects.push(fn) },
    'expo-router': { router: { push: value => profiles.push(value), back() {} } },
    'expo-status-bar': { StatusBar: 'StatusBar' }, 'expo-linear-gradient': { LinearGradient: 'Gradient' }, '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ bottom: 34 }) },
    '../components/SnakeLoader': { __esModule: true, default: 'Spinner' }, '../components/SnakeRefreshControl': { __esModule: true, default: 'Refresh' }, '../components/AppHeader': { __esModule: true, default: 'Header' }, '../components/SearchInput': { __esModule: true, default: 'Search' }, '../components/AvatarWithFallback': { __esModule: true, default: 'Avatar' },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../config/api': { API_CONFIG: { FRONT_URL: 'https://api.duyona.com/public/' } },
    '../src/hooks/useAppQueries': { useProfileQuery: () => ({ data: { id: 99 } }), useFollowingUsersQuery: () => ({ data: [ada, deniz] }) },
    '../src/services/closeFriends': {
      fetchCloseFriends: async () => { calls.push(['get']); return records; },
      addCloseFriend: async id => { calls.push(['add', id]); if (!fail) records = [...records, deniz]; return !fail; },
      removeCloseFriend: async id => { calls.push(['remove', id]); if (!fail) records = records.filter(u => u.id !== id); return !fail; },
    },
  };
  function load(file) { const mod = { exports: {} }; const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }); vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => name in mocks ? mocks[name] : name.startsWith('.') ? load(path.resolve(path.dirname(file), name + (path.extname(name) ? '' : '.js'))) : require(name), mod, mod.exports); return mod.exports; }
  const Screen = load('app/profile/close-friends.jsx').default;
  const render = () => { cursor = 0; tree = Screen(); };
  const find = (p, n = tree) => !n || typeof n !== 'object' ? [] : Array.isArray(n) ? n.flatMap(x => find(p, x)) : [...(p(n) ? [n] : []), ...(n.props?.children !== undefined ? find(p, n.props.children) : [])];
  render();
  return { render, find, calls, profiles, alerts, load: async () => { await effects.shift()(); await new Promise(r => setImmediate(r)); render(); }, press: async label => { const button = find(n => n.type === 'Button' && n.props.accessibilityLabel === label)[0]; assert.ok(button, label); await button.props.onPress(); render(); } };
}

test('adding and removing friends preserves membership and does not navigate', async () => {
  const h = setup(); await h.load();
  const avatar = h.find(n => n.type === 'Avatar' && n.props.label === 'Ada')[0];
  assert.equal(avatar.props.uri, 'https://api.duyona.com/public/storage/profiles/ada.jpg');
  await h.press('Deniz yakın arkadaşlara ekle'); assert.deepEqual(h.calls[1], ['add', 2]);
  assert.equal(h.profiles.length, 0);
  assert.equal(h.find(n => n.props.accessibilityLabel === 'Deniz yakın arkadaşlardan çıkar').length, 1);
  await h.press('Ada yakın arkadaşlardan çıkar'); assert.deepEqual(h.calls[2], ['remove', 1]);
  assert.equal(h.find(n => n.props.accessibilityLabel === 'Ada yakın arkadaşlara ekle').length, 1);
});

test('search, profile access and pull to refresh remain available', async () => {
  const h = setup(); await h.load();
  h.find(n => n.type === 'Search')[0].props.onChangeText('DENİZ'); h.render();
  assert.equal(h.find(n => n.type === 'Avatar').length, 1);
  await h.press('Deniz profilini aç'); assert.equal(h.profiles[0].params.id, '2');
  h.find(n => n.type === 'Scroll')[0].props.refreshControl.props.onRefresh(); await new Promise(r => setImmediate(r)); h.render();
  assert.equal(h.calls.filter(c => c[0] === 'get').length, 2);
});

test('failed membership change leaves the list intact and reports an error', async () => {
  const h = setup({ fail: true }); await h.load(); await h.press('Ada yakın arkadaşlardan çıkar');
  assert.equal(h.alerts.length, 1);
  assert.equal(h.find(n => n.props.accessibilityLabel === 'Ada yakın arkadaşlardan çıkar').length, 1);
});
