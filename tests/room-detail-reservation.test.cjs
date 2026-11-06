const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const code = babel.transformSync(fs.readFileSync('app/rooms/[id].jsx', 'utf8'), {
 filename: 'app/rooms/[id].jsx', babelrc: false, configFile: false,
 plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
}).code;
function render(room, { reserved = false, pending = false, shadow = false, owner = false } = {}) {
 let index = 0;
 const actions = [];
 const requests = [];
 const state = { 2: room, 3: { id: owner ? 9 : 2 }, 5: '7', 7: reserved, 11: pending };
 const Header = () => null;
 Header.IconButton = () => null;
 const mocks = {
  react: { ...React, useRef: initial => { index++; return { current: initial }; }, useState: initial => { const i = index++; return [i in state ? state[i] : initial, () => {}]; } },
  'react-native': { ...RN, TouchableOpacity: props => { actions.push(props); return React.createElement(RN.View, null, props.children); } },
  '@expo/vector-icons': { Ionicons: () => null },
  '@react-native-async-storage/async-storage': {},
  'expo-status-bar': { StatusBar: () => null },
  'expo-router': { useRouter: () => ({}), useLocalSearchParams: () => ({ id: '7' }) },
  'react-native-safe-area-context': { SafeAreaView: RN.View },
  '../components/AppModal': () => null,
  '../components/AppHeader': Header,
  '../src/config/api': { API_CONFIG: {} },
  '../src/context/RoomSessionContext': { useRoomSession: () => ({}) },
  '../src/context/ShadowMatchContext': { useShadowMatch: () => ({ shadowMatch: { status: shadow ? 'searching' : '' } }) },
  '../src/lib/roomCoverPresets': { __esModule: true, default: () => null, isRoomCoverPreset: () => false },
  '../src/lib/apiClient': { __esModule: true, default: {
   post: async url => { requests.push(['POST', url]); return {}; },
   delete: async url => { requests.push(['DELETE', url]); return {}; },
  } },
  '../../assets/images/icon-profile.png': 0,
 };
 const mod = { exports: {} };
 vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports);
 const html = renderToStaticMarkup(React.createElement(mod.exports.default));
 return { html, action: actions[0], requests };
}
const planned = { room_id: 7, room_mode: 'planned', user: { id: 9 }, max_participants: 10, reserved_count: 3 };
test('planned room offers reservation and posts to reservation endpoint', async () => {
 const result = render(planned);
 assert.ok(result.html.includes('Yer Ayırt'));
 assert.equal(result.action.disabled, false);
 await result.action.onPress();
 assert.deepEqual(result.requests, [['POST', '/rooms/7/reservation']]);
});
test('existing reservation can be cancelled even when full', async () => {
 const result = render({ ...planned, reserved_count: 10 }, { reserved: true });
 assert.ok(result.html.includes('Yer Ayırtmayı İptal Et'));
 assert.equal(result.action.disabled, false);
 await result.action.onPress();
 assert.deepEqual(result.requests, [['DELETE', '/rooms/7/reservation']]);
});
test('full rooms and pending reservations disable the action', () => {
 const full = render({ ...planned, reserved_count: 10 });
 assert.ok(full.html.includes('Kontenjan Doldu'));
 assert.equal(full.action.disabled, true);
 assert.equal(render(planned, { pending: true }).action.disabled, true);
});
test('live and opened planned rooms keep joining; owner keeps starting', () => {
 for (const room of [{ ...planned, room_mode: 'live' }, { ...planned, join_window_opened_at: '2026-11-05T12:00:00Z' }]) {
  const result = render(room);
  assert.ok(result.html.includes('Odaya Katıl'));
  assert.equal(result.action.disabled, false);
 }
 assert.ok(render(planned, { owner: true }).html.includes('Şimdi Katıl'));
});
test('shadow matching permits reservations while continuing to block live joins', () => {
 assert.equal(render(planned, { shadow: true }).action.disabled, false);
 assert.equal(render({ ...planned, room_mode: 'live' }, { shadow: true }).action.disabled, true);
});
