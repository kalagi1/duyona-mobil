const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const transform = file => babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;
function load(code, mocks) {
 const mod = { exports: {} };
 vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports);
 return mod.exports;
}
const discovery = load(transform('app/src/lib/roomDiscovery.js'), {});
const code = transform('app/components/Rooms.jsx');
const Header = p => React.createElement(RN.View, null, React.createElement(RN.Text, null, p.title), p.rightContent);
Header.IconButton = () => null;
function render({ live = [], upcoming = [], loading = false, error = false, search = '', sheet = null } = {}) {
 let index = 0;
 const overrides = { 24: sheet, 0: search, 4: loading, 5: error, 6: live, 7: upcoming, 8: Date.parse('2026-11-01T10:00:00Z') };
 const mocks = {
  '../src/services/favoriteManagers': { fetchFavoriteManagerIds: async () => [], subscribeFavoriteManagers: () => () => {} },
  react: { ...React, useState: initial => { const i = index++; return [i in overrides ? overrides[i] : typeof initial === 'function' ? initial() : initial, () => {}]; } },
  'react-native': { ...RN, Modal: props => props.visible ? React.createElement(RN.View, null, props.children) : null },
  '@expo/vector-icons': { Ionicons: () => null, MaterialIcons: () => null },
  '@react-native-async-storage/async-storage': {},
  'expo-router': { useRouter: () => ({}), useFocusEffect: () => {} },
  'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ top: 24, bottom: 34 }) },
  './AppHeader': Header,
  './AppModal': props => props.visible ? React.createElement(RN.View, null, props.children) : null,
  '../src/lib/feedback/store': { Alert: { alert: () => {} } },
  './SearchInput': () => null,
  './ProfilePostTabs': props => React.createElement(RN.View, null, props.tabs.map(tab => React.createElement(RN.Text, { key: tab.key }, tab.label))),
  './AvatarWithFallback': () => null,
  '../src/theme/emptyState': {},
  '../src/theme/header': {},
  '../src/config/api': { API_CONFIG: { FRONT_URL: 'https://api.duyona.com/public/' } },
  '../src/context/RoomSessionContext': { useRoomSession: () => ({}) },
  '../src/context/ShadowMatchContext': { useShadowMatch: () => ({}) },
  '../src/lib/apiClient': {},
  '../src/lib/avatar': { getAvatarInitials: () => 'AD' },
  '../src/lib/roomCoverPresets': { __esModule: true, default: () => null, isRoomCoverPreset: () => false },
  '../src/lib/roomDiscovery': discovery,
  '../src/lib/queryClient': {},
  '../src/services/queryOptions': {},
  '../../assets/images/icon-profile.png': 0,
 };
 const Screen = load(code, mocks).default;
 return renderToStaticMarkup(React.createElement(Screen, { embedded: true }));
}
const liveRoom = { id: 1, room_title: 'Canlı kaygı sohbeti', user_id: 2, participant_count: 3 };
const plannedRoom = { id: 2, room_title: 'Yakın sohbet', user_id: 3, scheduled_at: '2026-11-01T12:00:00Z' };
test('live discovery renders status and preserves join actions', () => {
 const html = render({ live: [liveRoom], upcoming: [plannedRoom] });
 assert.ok(html.includes('1 oda şu an canlı'));
 assert.ok(html.includes('Canlı kaygı sohbeti'));
 assert.ok(html.includes('Katıl'));
 assert.ok(html.includes('Yer Ayırt'));
});
test('without live rooms, nearest scheduled room is still directly visible', () => {
 const html = render({ upcoming: [plannedRoom] });
 assert.ok(html.includes('Şu an canlı oda yok'));
 assert.ok(html.includes('En yakın sohbet'));
 assert.ok(html.includes('Yakın sohbet'));
});
test('failed and loading requests are not described as no live rooms', () => {
 assert.ok(!render({ error: true }).includes('Şu an canlı oda yok'));
 assert.ok(render({ error: true }).includes('Yeniden dene'));
 assert.ok(render({ loading: true }).includes('Odalar hazırlanıyor'));
 assert.ok(!render({ loading: true }).includes('Şu an canlı oda yok'));
});
test('both room sections remain visible without tabs and search handles no matches', () => {
 const html = render({ live: [liveRoom], upcoming: [plannedRoom] });
 assert.ok(html.includes('Canlı kaygı sohbeti'));
 assert.ok(!html.includes('role="tab"'));
 assert.ok(html.includes('Yakın sohbet'));
 assert.ok(render({ live: [liveRoom], search: 'eşleşmeyen' }).includes('Aramana uygun oda bulunamadı'));
});
test('initial list is bounded with a visible expansion action', () => {
 const live = Array.from({ length: 8 }, (_, i) => ({ ...liveRoom, id: i + 1, room_title: `Sohbet ${i + 1}` }));
 const html = render({ live });
 assert.ok(html.includes('Sohbet 6'));
 assert.ok(!html.includes('Sohbet 7'));
 assert.ok(html.includes('Daha fazla canlı oda'));
});

test('room detail sheet retains reservation states and expandable description', () => {
 const room = { ...plannedRoom, room_id: 2, creator_name: 'Ada', description: 'Sohbet açıklaması. '.repeat(20), max_participants: 10, reserved_count: 4 };
 const available = render({ sheet: room });
 assert.ok(available.includes('Sohbet hakkında'));
 assert.ok(available.includes('Devamını oku'));
 assert.ok(available.includes('6 kişilik yer var'));
 assert.ok(available.includes('Yerimi Ayırt'));
 const reserved = render({ sheet: { ...room, my_reservation: true } });
 assert.ok(reserved.includes('Bu sohbette yerin ayrıldı'));
 assert.ok(reserved.includes('Yer Ayırtmayı İptal Et'));
 const full = render({ sheet: { ...room, reserved_count: 10 } });
 assert.ok(full.includes('Kontenjan Doldu'));
});
