const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const transform = file => babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;
function load(code, mocks, dev = false) {
 const mod = { exports: {} };
 vm.runInThisContext('(function(require,module,exports,__DEV__){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports, dev);
 return mod.exports;
}
const discovery = load(transform('app/src/lib/roomDiscovery.js'), {});
const apiConfig = { API_CONFIG: { FRONT_URL: 'https://api.duyona.com/public/' } };
const mediaUrl = load(transform('app/src/lib/mediaUrl.js'), { '../config/api': apiConfig });
const code = transform('app/components/Rooms.jsx');
const joinModeCode = transform('app/components/RoomJoinModeSheet.jsx');
const Header = p => React.createElement(RN.View, null, React.createElement(RN.Text, null, p.title), p.rightContent);
Header.IconButton = () => null;
function render({ live = [], upcoming = [], details = {}, expanded = null, loading = false, error = false, search = '', sheet = null, dev = false, interaction, focus } = {}) {
 let index = 0;
 let refIndex = 0;
 const overrides = { 24: sheet, 13: expanded, 11: interaction?.user ?? null, 10: details, 0: search, 4: loading, 5: error, 6: live, 7: upcoming, 8: Date.parse('2026-11-01T10:00:00Z') };
 const mocks = {
  '../src/services/favoriteManagers': { fetchFavoriteManagerIds: async () => [], subscribeFavoriteManagers: () => () => {} },
  react: {
   ...React,
   useState: initial => {
    const i = index++;
    const value = i in overrides ? overrides[i] : typeof initial === 'function' ? initial() : initial;
    if (!interaction) return [value, () => {}];
    if (!interaction.state.has(i)) interaction.state.set(i, value);
    return [interaction.state.get(i), update => interaction.state.set(i, typeof update === 'function' ? update(interaction.state.get(i)) : update)];
   },
   useRef: initial => {
    if (!interaction) return React.useRef(initial);
    const i = refIndex++;
    if (!interaction.refs.has(i)) interaction.refs.set(i, { current: initial });
    return interaction.refs.get(i);
   },
  },
  'react-native': {
   ...RN,
   TouchableOpacity: props => {
    if (props.accessibilityLabel) interaction?.buttons.set(props.accessibilityLabel, props);
    return React.createElement(RN.TouchableOpacity, props);
   },
   Image: ({ source, blurRadius }) => React.createElement('img', { src: source?.uri, alt: '', 'data-blur': blurRadius }),
   Modal: props => props.visible ? React.createElement(RN.View, null, props.children) : null,
  },
  '@expo/vector-icons': { Ionicons: () => null, MaterialIcons: () => null },
  '@react-native-async-storage/async-storage': { setItem: async () => {} },
  'expo-router': { useRouter: () => interaction?.router ?? {}, useFocusEffect: effect => { if (focus) focus.effect = effect; } },
  '../src/lib/safeNavigation': { useIsFocused: () => focus?.tabOpen ?? true },
  'expo-linear-gradient': {
   LinearGradient: ({ colors, style }) => React.createElement(RN.View, { style, testID: 'room-card-cover-scrim', dataSet: { colors: colors.join('|') } }),
  },
  'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ top: 24, bottom: 34 }) },
  './SnakeLoader': { __esModule: true, default: () => React.createElement('i', { 'data-loader': 'snake' }) },
  './RoomsEmptyGuide': { __esModule: true, default: ({ planned }) => React.createElement('i', { 'data-guide': planned ? 'planned' : 'notify' }) },
  './SnakeRefreshControl': { __esModule: true, default: 'RefreshControl' },
  './AppHeader': Header,
  './AppModal': props => props.visible ? React.createElement(RN.View, null, props.children) : null,
  '../src/lib/feedback/store': { Alert: { alert: () => {} } },
  './SearchInput': () => null,
  './ProfilePostTabs': props => React.createElement(RN.View, null, props.tabs.map(tab => React.createElement(RN.Text, { key: tab.key }, tab.label))),
  './AvatarWithFallback': () => null,
  '../src/theme/emptyState': {},
  '../src/theme/header': {},
  '../src/config/api': apiConfig,
  '../src/context/RoomSessionContext': { useRoomSession: () => ({ pendingJoinRequest: interaction?.pending, requestJoinForRoom: async value => { interaction.pending = value; } }) },
  '../src/context/ShadowMatchContext': { useShadowMatch: () => ({}) },
  '../src/lib/apiClient': interaction?.apiClient ?? {},
  '../src/lib/avatar': { getAvatarInitials: () => 'AD' },
  '../src/lib/mediaUrl': mediaUrl,
  '../src/lib/roomCoverPresets': {
   __esModule: true,
   default: ({ presetKey, blurRadius }) => React.createElement('span', { 'data-cover': presetKey, 'data-blur': blurRadius }),
   isRoomCoverPreset: value => value?.startsWith('preset:'),
   toRoomCoverPresetValue: value => value ? `preset:${value}` : '',
  },
  '../src/lib/roomDiscovery': discovery,
  '../src/lib/queryClient': focus ? { queryClient: focus.queryClient, ROOM_LIST_FRESH_MS: 5000 } : {},
  '../src/services/queryOptions': focus ? { roomListQueryOptions: options => ({ room: true, ...options }), profileQueryOptions: () => ({}) } : {},
  '../../assets/images/icon-profile.png': 0,
 };
 mocks['./RoomJoinModeSheet'] = load(joinModeCode, mocks, dev);
 const Screen = load(code, mocks, dev).default;
 return renderToStaticMarkup(React.createElement(Screen, { embedded: true }));
}
const liveRoom = { id: 1, room_title: 'Canlı kaygı sohbeti', user_id: 2, participant_count: 3 };
const plannedRoom = { id: 2, room_title: 'Yakın sohbet', user_id: 3, scheduled_at: '2026-11-01T12:00:00Z' };
test('tapping the named join button shows progress, preserves server errors, and shows approval pending', async () => {
 const requests = [];
 let respond;
 let reject;
 const interaction = {
  user: { id: 8, name: 'Deniz', profile_image: 'deniz.png', is_premium: true },
  state: new Map(), refs: new Map(), buttons: new Map(),
  apiClient: {
   post: (path, body) => {
    requests.push([path, body.is_anonymous]);
    return new Promise((resolve, onReject) => { respond = resolve; reject = onReject; });
   },
  },
 };
 const view = () => {
  interaction.buttons.clear();
  return render({ live: [{ ...liveRoom, allow_anonymous: true }], interaction });
 };
 const named = () => interaction.buttons.get('Kendi ismimle katıl');
 view();
 interaction.buttons.get('Katıl').onPress({ stopPropagation() {} });
 assert.ok(view().includes('Kendi ismimle katıl'));
 assert.deepEqual(requests, []);

 const first = named().onPress();
 assert.ok(view().includes('Katılım isteği gönderiliyor'));
 assert.equal(named().disabled, true);
 await named().onPress();
 assert.deepEqual(requests, [['/rooms/1/join-request', 0]]);
 reject({ response: { data: { message: 'Oda artık aktif değil.' } } });
 await first;
 assert.ok(view().includes('Oda artık aktif değil.'));
 assert.equal(named().disabled, false);
 assert.equal(interaction.pending, undefined);

 const retry = named().onPress();
 respond({ data: { request_id: 2 } });
 await retry;
 assert.ok(view().includes('Katılım isteği gönderildi.'));
 assert.equal(named(), undefined);
 assert.equal(interaction.buttons.get('Onay bekleniyor').disabled, true);
 assert.equal(interaction.pending.requestId, '2');
 assert.equal(interaction.pending.joinParams.name, 'Deniz');
 assert.equal(interaction.pending.joinParams.profileImage, 'deniz.png');
 assert.deepEqual(requests, [['/rooms/1/join-request', 0], ['/rooms/1/join-request', 0]]);
});

test('live discovery renders status and preserves join actions', () => {
 const html = render({ live: [liveRoom], upcoming: [plannedRoom] });
 assert.ok(html.includes('1 oda şu an canlı'));
 assert.ok(!html.includes('/icon-grup.png'));
 assert.ok(html.includes('Canlı kaygı sohbeti'));
 assert.match(html, /kişi sohbette/);
 assert.doesNotMatch(html, />CANLI</);
 assert.ok(html.includes('Katıl'));
 assert.ok(html.includes('Yer Ayırt'));
});
test('live and planned rooms show their selected cover as a blurred card background', () => {
 const options = {
  live: [{ ...liveRoom, room_cover: 'preset:sahil' }],
  upcoming: [{ ...plannedRoom, cover_preset: 'gece' }],
  details: { 1: { room_cover: 'preset:nefes' }, [plannedRoom.room_id]: { room_cover: 'preset:nefes' } },
 };
 for (const expanded of [null, '1']) {
  const html = render({ ...options, expanded });
  assert.equal(html.match(/data-testid="room-card-cover-background"/g)?.length, 2);
  assert.equal(html.match(/data-testid="room-card-cover-scrim"/g)?.length, 2);
  assert.match(html, /data-colors="rgba\(24, 16, 14, 0\.60\)\|rgba\(24, 16, 14, 0\.78\)"/);
  assert.equal(html.match(/data-cover="preset:sahil" data-blur="2"/g)?.length, 1);
  assert.ok(html.includes('data-cover="preset:gece" data-blur="2"'));
  assert.ok(!html.includes('data-cover="preset:nefes"'));
  assert.ok(html.includes('Katıl'));
  assert.ok(html.includes('Yer Ayırt'));
 }
 const fallback = render({
  live: [{ ...liveRoom, room_cover: '  ' }],
  upcoming: [{ ...plannedRoom, room_cover: 'public/storage/room_covers/photo.jpg' }],
  details: { 1: { room_cover: 'preset:tepeler' } },
 });
 assert.ok(fallback.includes('data-cover="preset:tepeler"'));
 assert.match(fallback, /src="https:\/\/api\.duyona\.com\/public\/storage\/room_covers\/photo\.jpg"[^>]*data-blur="3"/);
 const local = render({ live: [liveRoom], details: { 1: { room_cover: 'file:///cache/cover.jpg' } } });
 assert.match(local, /src="file:\/\/\/cache\/cover\.jpg"[^>]*data-blur="3"/);
});
test('without live rooms, nearest scheduled room is still directly visible', () => {
 const html = render({ upcoming: [plannedRoom] });
 assert.ok(html.includes('Şu an canlı oda yok'));
 assert.ok(html.includes('data-guide="planned"'));
 assert.ok(render().includes('data-guide="notify"'));
 assert.ok(!render({ live: [liveRoom] }).includes('data-guide'));
 assert.ok(html.includes('En yakın sohbet'));
 assert.ok(html.includes('Yakın sohbet'));
});
test('failed and loading requests are not described as no live rooms', () => {
 assert.ok(!render({ error: true }).includes('Şu an canlı oda yok'));
 assert.ok(render({ error: true }).includes('Yeniden dene'));
 assert.ok(render({ loading: true }).includes('Sohbetlere bakıyoruz'));
 assert.ok(render({ loading: true }).includes('data-loader="snake"'));
 assert.ok(!render({ error: true }).includes('data-loader="snake"'));
 assert.ok(!render({ loading: true }).includes('Şu an canlı oda yok'));
});
test('the room list refreshes every 15 seconds only while its own tab is open', t => {
 t.mock.timers.enable({ apis: ['setInterval'] });
 let refreshes = 0;
 // Her yenileme oda listesini bir kez ister; canli odalar icin ikinci istek yok.
 const queryClient = { fetchQuery: async options => { if (options.room) refreshes++; return []; } };
 const closed = { tabOpen: false, queryClient };
 render({ focus: closed });
 assert.equal(closed.effect(), undefined);
 t.mock.timers.tick(60000);
 assert.equal(refreshes, 0);
 // Sekmeye donunce beklemeden yenilenir, sonra 15 saniyede bir.
 const open = { tabOpen: true, queryClient };
 render({ focus: open });
 const leave = open.effect();
 assert.equal(refreshes, 1);
 t.mock.timers.tick(30000);
 assert.equal(refreshes, 3);
 leave();
 t.mock.timers.tick(60000);
 assert.equal(refreshes, 3);
});
test('opening the tab reuses a list younger than 5 seconds', async () => {
 const seen = [];
 const focus = { tabOpen: true, queryClient: { fetchQuery: async options => { if (options.room) seen.push(options.staleTime); return []; } } };
 render({ focus });
 focus.effect()();
 assert.deepEqual(seen, [5000]);
 const { queryClient: client, refreshRoomLists } = load(transform('app/src/lib/queryClient.js'), {});
 const key = ['rooms', { include_counts: '1' }];
 const stale = () => client.getQueryState(key).isInvalidated;
 client.setQueryData(key, [], { updatedAt: Date.now() - 1000 });
 await refreshRoomLists();
 assert.equal(stale(), false);
 client.setQueryData(key, [], { updatedAt: Date.now() - 6000 });
 await refreshRoomLists();
 assert.equal(stale(), true);
 client.clear();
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

test('tapping the host in the detail sheet closes it and opens their profile', t => {
 t.mock.timers.enable({ apis: ['setTimeout'] });
 const room = { ...plannedRoom, room_id: 2, creator_name: 'Ada', user_id: 7, user: { id: 7, role: 'psychologist', profile_image: 'ada.jpg' } };
 const open = (sheet, user) => {
  const interaction = { user, state: new Map(), refs: new Map(), buttons: new Map(), pushed: [] };
  interaction.router = { push: value => interaction.pushed.push(value) };
  const html = render({ sheet, interaction });
  const press = interaction.buttons.get('Sohbeti yöneten Ada, profilini aç')?.onPress;
  press?.();
  assert.equal(interaction.pushed.length, 0);
  t.mock.timers.tick(400);
  return { html, press, pushed: interaction.pushed, sheet: interaction.state.get(24) };
 };
 const other = open(room, { id: 1 });
 assert.equal(other.sheet, null);
 assert.equal(other.pushed.length, 1);
 assert.equal(other.pushed[0].pathname, '/appointment/detail');
 assert.equal(other.pushed[0].params.id, '7');
 assert.equal(other.pushed[0].params.role, 'psychologist');
 assert.equal(other.pushed[0].params.name, 'Ada');
 assert.deepEqual(open(room, { id: 7 }).pushed, ['/profile']);
 // Kimin yonettigi bilinmiyorsa satir basilabilir gorunmez.
 const unknown = open({ ...plannedRoom, room_id: 2, creator_name: 'Ada', user_id: null, user: null }, { id: 1 });
 assert.equal(unknown.press, undefined);
 assert.ok(unknown.html.includes('Sohbeti yöneten'));
});

test('development mode lists real live rooms without the static preview', () => {
 const html = render({ dev: true, live: [liveRoom] });
 assert.match(html, /Canlı kaygı sohbeti/);
 assert.doesNotMatch(html, /Deneme Odası/);
 assert.match(render({ dev: true, search: 'deneme' }), /Aramana uygun oda bulunamadı/);
});

const homeHighlightCode = transform('app/components/HomeRoomHighlight.jsx');
function renderHomeHighlights({ rooms = [], dev = false } = {}) {
 const mocks = {
  'react-native': {
   ...RN,
   ScrollView: ({ children, horizontal }) => React.createElement('div', { 'data-horizontal': horizontal }, children),
  },
  '@expo/vector-icons': { Ionicons: () => null },
  '@tanstack/react-query': { useQuery: () => ({ data: rooms }) },
  'expo-router': { router: {} },
  './AvatarWithFallback': ({ uri, label }) => React.createElement('img', { src: uri, alt: label }),
  '../src/lib/mediaUrl': { resolveMediaUrl: path => path && `https://example.com/${path}` },
  '../src/lib/roomDiscovery': discovery,
  '../src/lib/safeNavigation': { useIsFocused: () => true },
  '../src/services/queryOptions': { roomListQueryOptions: options => options },
 };
 const Screen = load(homeHighlightCode, mocks, dev).default;
 return renderToStaticMarkup(React.createElement(Screen));
}

test('home lays out distinct live and upcoming rooms horizontally with owner avatars', () => {
 const first = { ...liveRoom, user: { name: 'Ada', profile_image: 'storage/ada.jpg' } };
 const second = { ...liveRoom, id: 4, room_title: 'İkinci canlı sohbet', creator_name: 'Ece', creator_avatar_url: 'ece.jpg' };
 const upcoming = { ...plannedRoom, scheduled_at: new Date(Date.now() + 3600000).toISOString() };
 const html = renderHomeHighlights({ rooms: [first, second, upcoming] });
 assert.match(html, /data-horizontal="true"/);
 assert.match(html, /Canlı kaygı sohbeti.*İkinci canlı sohbet.*Yakın sohbet/);
 assert.match(html, /src="https:\/\/example\.com\/storage\/ada\.jpg" alt="Ada"/);
 assert.match(html, /src="https:\/\/example\.com\/ece\.jpg" alt="Ece"/);
 assert.equal((html.match(/role="button"/g) || []).length, 3);
 assert.doesNotMatch(html, /Deneme Odası/);
});

test('home hides the room section in development when there are no rooms', () => {
 assert.equal(renderHomeHighlights({ dev: true }), '');
});
