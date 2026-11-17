const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');

function load(file, mocks = {}) {
  const mod = { exports: {} };
  const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] });
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => {
    if (name in mocks) return mocks[name];
    return name.startsWith('.') ? load(path.resolve(path.dirname(file), name + '.js'), mocks) : require(name);
  }, mod, mod.exports);
  return mod.exports;
}
const RN = require('react-native-web');
function createChat(server) {
 const state = [], refs = [], alerts = [], writes = [];
 let stateIndex = 0, refIndex = 0, focus;
 const api = {
  get: async () => ({ data: { items: [], is_group: true, is_muted: server.muted, name: 'Grup' } }),
  put: async (url, body) => {
   writes.push({ url, body });
   if (server.wait) await server.wait;
   if (server.fail) throw new Error('offline');
   server.muted = body.is_muted;
   return { data: { is_muted: server.muted ? '1' : '0' } };
  },
 };
 const service = load('app/src/services/directMessages.js', {
  './accountSessions': { getAccountRevision: () => 0, isCurrentAccountRevision: revision => revision === 0 },
  '../lib/messageAvatar': { messageSenderAvatar: () => null }, '../lib/mediaUrl': { resolveMediaUrl: x => x },
  '../lib/messageReply': { replyFields: () => ({}) }, '../config/api': { API_CONFIG: {} },
  '@react-native-async-storage/async-storage': {}, '../lib/queryClient': {}, './queryOptions': {}, '../lib/apiClient': api,
 });
 const Screen = load('app/messages/chat.jsx', {
  react: { ...React,
   useState: initial => { const i = stateIndex++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }]; },
   useRef: initial => { const i = refIndex++; return refs[i] || (refs[i] = { current: initial }); },
   useEffect() {}, useCallback: fn => fn, useMemo: fn => fn(),
  },
  'react-native': { ...Object.fromEntries(['KeyboardAvoidingView','Pressable','ScrollView','Text','TextInput','TouchableOpacity','View','Image','ActivityIndicator'].map(x => [x,x])), Platform: { OS: 'ios' }, StyleSheet: { create: x => x, flatten: RN.StyleSheet.flatten }, AppState: { currentState: 'active' } },
  'expo-router': { router: {}, useLocalSearchParams: () => ({ conversationId: '77', myUserId: '3', isGroup: '1', targetName: 'Grup' }) },
  'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
  '../src/lib/safeNavigation': { useFocusEffect: fn => { focus = fn; } },
  '../src/services/directMessages': { ...service, formatLastSeenLabel: () => '', updateMessagePresence: async () => {}, markConversationRead: async () => {}, toAbsoluteMedia: x => x },
  '../../modules/stories/viewer/StoryReplyCard': { __esModule: true, default: 'StoryReplyCard' },
    '../components/MessageComposerInput': { __esModule: true, default: 'MessageComposerInput' },
  '../components/GroupMessageRow': { __esModule: true, default: 'GroupMessageRow' },
  '../components/AppHeader': { __esModule: true, default: Object.assign(() => null, { IconButton: 'HeaderButton' }) },
  '../components/MenuBottomSheet': { __esModule: true, default: 'Menu' },
  '../components/AppModal': { __esModule: true, default: 'Modal' },
  '../components/AvatarWithFallback': { __esModule: true, default: 'Avatar' },
  '../components/SwipeDeleteMessage': { __esModule: true, default: 'Swipe' },
  '../components/VoiceMessage': { VoiceMessage: 'Voice', VoiceRecorderButton: 'Recorder' },
  '@expo/vector-icons': { Ionicons: 'Icon', MaterialIcons: 'Icon' },
  'expo-image-picker': {}, '@react-native-async-storage/async-storage': {},
  '../src/theme/formInput': { formContainerStyle: x => x },
  '../src/lib/messageAvatar': {}, '../src/lib/messageReply': {}, '../src/lib/reportNavigation': {},
  '../src/services/conversationPins': {}, '../src/lib/optimizeImageUpload': {}, '../src/lib/blockedUsers': {},
  '../src/lib/queryClient': {}, '../src/services/queryOptions': {},
  '../src/services/ablyClient': { getAblyClient: () => null },
  '../src/lib/apiClient': api, '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
 }).default;
 function render() { stateIndex = 0; refIndex = 0; return Screen(); }
 function controls(node, result = []) {
  if (!node || typeof node !== 'object') return result;
  if (Array.isArray(node)) { node.forEach(n => controls(n, result)); return result; }
  if (!React.isValidElement(node)) return result;
  if (node.props.accessibilityRole === 'switch') result.push(node);
  for (const key of ['children', 'rightContent', 'leftContent']) controls(node.props[key], result);
  return result;
 }
 return { writes, alerts, render, controls, async open() {
  render(); const cleanup = focus();
  try { await new Promise(resolve => setImmediate(resolve)); } finally { cleanup(); }
  return controls(render());
 } };
}
test('group chat has exactly one notification switch before and after loading', async () => {
 const chat = createChat({ muted: false });
 const initial = chat.controls(chat.render());
 assert.equal(initial.length, 1);
 assert.equal(initial[0].props.disabled, true);
 const [control] = await chat.open();
 assert.equal(control.props.accessibilityLabel, 'Bildirimleri Kapat');
 assert.equal(control.props.accessibilityState.checked, true);
 assert.equal(control.props.disabled, false);
});
test('notification off/on persists through reopening the group chat', async () => {
 const server = { muted: false };
 const chat = createChat(server);
 let [control] = await chat.open();
 await control.props.onPress();
 assert.deepEqual(chat.writes[0], { url: '/messages/conversations/77/notifications', body: { is_muted: true } });
 [control] = await createChat(server).open();
 assert.equal(control.props.accessibilityLabel, 'Bildirimleri Aç');
 assert.equal(control.props.accessibilityState.checked, false);
 await control.props.onPress();
 [control] = await createChat(server).open();
 assert.equal(control.props.accessibilityLabel, 'Bildirimleri Kapat');
 assert.equal(control.props.accessibilityState.checked, true);
});
test('saving blocks duplicate writes and failed requests keep the saved preference', async () => {
 let finish;
 const server = { muted: true, wait: new Promise(resolve => { finish = resolve; }) };
 const chat = createChat(server);
 const [control] = await chat.open();
 const saving = control.props.onPress();
 await control.props.onPress();
 assert.equal(chat.writes.length, 1);
 assert.equal(chat.controls(chat.render())[0].props.disabled, true);
 finish(); await saving;
 assert.equal(chat.controls(chat.render())[0].props.accessibilityState.checked, true);
 server.fail = true;
 await chat.controls(chat.render())[0].props.onPress();
 assert.equal(server.muted, false);
 assert.equal(chat.controls(chat.render())[0].props.accessibilityState.checked, true);
 assert.equal(chat.alerts.at(-1)[0], 'Hata');
});
test('saved boolean and numeric notification preferences are read consistently', async () => {
 for (const value of [true, 1, '1', false, 0, '0']) {
  const [control] = await createChat({ muted: value }).open();
  assert.equal(control.props.accessibilityState.checked, ![true, 1, '1'].includes(value));
 }
});
