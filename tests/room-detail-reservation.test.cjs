const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const transform = file => babel.transformSync(fs.readFileSync(file, 'utf8'), {
 filename: file, babelrc: false, configFile: false,
 plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'],
}).code;
function load(code, mocks) {
 const mod = { exports: {} };
 vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports);
 return mod.exports;
}
const code = transform('app/rooms/[id].jsx');
const joinModeCode = transform('app/components/RoomJoinModeSheet.jsx');
function render(room, { reserved = false, pending = false, shadow = false, owner = false, approval, join } = {}) {
 let index = 0;
 const actions = [];
 const requests = [];
 const routes = [];
 const sessions = [];
 const effects = [];
 const state = { 2: room, 3: { id: owner ? 9 : 2, name: 'Deniz', is_premium: Boolean(join) }, 5: '7', 7: reserved, 11: pending };
 const Header = () => null;
 Header.IconButton = () => null;
 const mocks = {
  react: {
   ...React,
   useRef: initial => {
    const i = index++;
    if (!join) return { current: initial };
    if (!join.refs.has(i)) join.refs.set(i, { current: initial });
    return join.refs.get(i);
   },
   useState: initial => {
    const i = index++;
    return [join?.state.has(i) ? join.state.get(i) : i in state ? state[i] : initial, value => join?.state.set(i, value)];
   },
   useEffect: (effect, deps) => effects.push({ effect, deps }),
  },
  'react-native': { ...RN, TouchableOpacity: props => { actions.push(props); return React.createElement(RN.View, null, props.children); } },
  '@expo/vector-icons': { Ionicons: () => null },
  '@react-native-async-storage/async-storage': {},
  'expo-status-bar': { StatusBar: () => null },
  'expo-router': { useRouter: () => ({ push: route => routes.push(route) }), useLocalSearchParams: () => ({ id: '7', approvalRequestId: approval && '73' }) },
  'react-native-safe-area-context': { SafeAreaView: RN.View },
  './AppModal': props => props.visible ? React.createElement(RN.View, null, props.children) : null,
  '../components/AppHeader': Header,
  '../src/config/api': { API_CONFIG: {} },
  '../src/context/RoomSessionContext': { useRoomSession: () => ({
   hydrationDone: true,
   openActiveRoomSession: async session => { sessions.push(session); },
   pendingJoinRequest: join?.pending,
   requestJoinForRoom: async request => { join.pending = request; },
  }) },
  '../src/context/ShadowMatchContext': { useShadowMatch: () => ({ shadowMatch: { status: shadow ? 'searching' : '' } }) },
  '../src/lib/shareContent': { shareContent() {} },
  '../src/lib/roomDiscovery': require('../app/src/lib/roomDiscovery.js'),
  '../src/lib/roomCoverPresets': { __esModule: true, default: () => null, isRoomCoverPreset: () => false },
  '../src/services/accountSessions': { getAccountRevision: () => 0, isCurrentAccountRevision: revision => revision === 0 },
  '../src/lib/apiClient': { __esModule: true, default: {
   get: async (url, config) => { requests.push(['GET', url, config.params]); return { data: approval }; },
   post: async (url, data) => {
    if (join && url.endsWith('/join-request')) return join.post(url, data);
    requests.push(['POST', url]);
    return {};
   },
   delete: async url => { requests.push(['DELETE', url]); return {}; },
  } },
  '../../assets/images/icon-profile.png': { uri: '/icon-profile.png' },
 };
 mocks['../components/RoomJoinModeSheet'] = load(joinModeCode, mocks);
 const html = renderToStaticMarkup(React.createElement(load(code, mocks).default));
 const autoJoin = effects.find(({ deps }) => deps.includes(JSON.stringify(['7', '73'])))?.effect;
 return { html, action: actions.findLast(action => !action.accessibilityLabel), namedAction: actions.find(action => action.accessibilityLabel === 'Kendi ismimle katıl'), hostAction: actions.find(action => action.accessibilityLabel?.endsWith('profilini aç')), requests, routes, sessions, autoJoin };
}
const planned = { room_id: 7, room_mode: 'planned', user: { id: 9 }, max_participants: 10, reserved_count: 3 };
const approved = { id: 73, room_id: '7', status: 'approved', is_anonymous: false, room_is_ended: false };

test('named entry from room details sends one request and displays its actual result', async () => {
 const room = { ...planned, room_mode: 'live', allow_anonymous: true };
 const requests = [];
 let rejectRequest;
 const join = { state: new Map(), refs: new Map(), post(url, data) {
  requests.push([url, data.is_anonymous]);
  return new Promise((_, reject) => { rejectRequest = reject; });
 } };
 const screen = () => render(room, { join });
 await screen().action.onPress();
 assert.deepEqual(requests, []);
 const button = screen().namedAction;
 const sending = button.onPress();
 await button.onPress();
 assert.deepEqual(requests, [['/rooms/7/join-request', 0]]);
 assert.match(screen().html, /Katılım isteği gönderiliyor…/);
 rejectRequest({ response: { data: { message: 'Sunucu hatası' } } });
 await sending;
 assert.match(screen().html, /Sunucu hatası/);
 assert.equal(screen().namedAction.disabled, false);

 join.post = async () => ({ data: { status: 'pending' } });
 await screen().namedAction.onPress();
 assert.match(screen().html, /Sunucu katılım isteğini doğrulamadı/);
 assert.equal(join.pending, undefined);

 join.post = async () => ({ data: { request_id: 73 } });
 await screen().namedAction.onPress();
 assert.equal(screen().namedAction, undefined);
 assert.match(screen().html, /Onay bekleniyor/);
 assert.equal(screen().action.disabled, true);
 assert.equal(join.pending.joinParams.isAnonim, 0);
 assert.equal(join.pending.joinParams.displayName, 'Deniz');
});

test('tapping the approval uses the existing request even without a local pending session', async () => {
 const result = render({ ...planned, room_mode: 'live' }, { approval: { ...approved, is_anonymous: true } });
 const cleanup = result.autoJoin();
 await new Promise(resolve => setTimeout(resolve, 10));
 cleanup();
 assert.deepEqual(result.requests, [['GET', '/rooms/7/join-request-status', { request_id: '73' }]]);
 assert.equal(result.sessions[0].params.username, 'Rumuz');
 assert.equal(result.sessions[0].params.isAnonim, 1);
 assert.equal(result.sessions[0].params.profileImage, '');
});

test('the approval action preserves named entry and refuses invalid or closed approvals', async () => {
 const live = { ...planned, room_mode: 'live' };
 const named = render(live, { approval: approved });
 await named.action.onPress();
 assert.equal(named.sessions[0].params.isAnonim, 0);
 for (const approval of [{ ...approved, status: 'pending' }, { ...approved, room_id: '8' }, { ...approved, room_is_ended: true }]) {
  const result = render(live, { approval });
  await result.action.onPress();
  assert.deepEqual(result.sessions, []);
  assert.equal(result.requests.length, 1);
  assert.equal(result.requests[0][0], 'GET');
 }
 const closed = render({ ...live, is_ended: true }, { approval: approved });
 assert.equal(closed.autoJoin(), undefined);
 assert.deepEqual(closed.requests, []);
});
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

test('closed rooms show a disabled action for guests and hosts with or without a reservation', () => {
 for (const [room, options] of [
  [{ ...planned, room_mode: 'live', is_ended: true }, { shadow: true }],
  [{ ...planned, is_ended: 1 }, { reserved: true }],
  [{ ...planned, is_ended: '1' }, { owner: true }],
 ]) {
  const result = render(room, options);
  assert.match(result.html, /Oda Kapandı/);
  assert.doesNotMatch(result.html, /Odaya Katıl|Şimdi Katıl|Yer Ayırt|Gölge sohbet eşleşmesi bekliyorsun/);
  assert.equal(result.action.disabled, true);
  assert.equal(result.action.onPress, undefined);
 }
});

test('tapping the room host opens their user profile from either room payload shape', () => {
 const host = { name: 'Deniz', username: 'deniz' };
 for (const identity of [{ user: { ...host, id: 9 } }, { user_id: 9, user: host }]) {
  const result = render({ ...planned, ...identity });
  assert.equal(result.hostAction.accessibilityLabel, 'Deniz profilini aç');
  result.hostAction.onPress();
  assert.equal(result.routes[0].pathname, '/appointment/detail');
  assert.equal(result.routes[0].params.id, '9');
  assert.equal(result.routes[0].params.username, 'deniz');
 }
 assert.equal(render({ ...planned, user: { name: 'Deniz' } }).hostAction, undefined);
});
