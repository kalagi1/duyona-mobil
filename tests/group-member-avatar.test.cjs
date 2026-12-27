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
const config = { API_CONFIG: { FRONT_URL: 'https://api.duyona.com/public/' } };
const avatars = load('app/src/lib/messageAvatar.js', { '../config/api': config });

test('group avatars use the current profile photo and normalize storage paths', () => {
  assert.equal(avatars.messageUserAvatar({ profile_image: 'profiles/new.jpg', avatar_url: 'https://example.test/old.jpg' }), 'https://api.duyona.com/public/storage/profiles/new.jpg');
  assert.equal(avatars.messageSenderAvatar({ user: { avatar_url: 'https://example.test/person.jpg' } }), 'https://example.test/person.jpg');
  assert.equal(avatars.messageSenderAvatar({ sender_avatar_url: 'storage/profiles/person.jpg' }), 'https://api.duyona.com/public/storage/profiles/person.jpg');
  assert.equal(avatars.messageUserAvatar({}), null);
});

test('message history retains sender photos instead of dropping the API field', async () => {
  const service = load('app/src/services/directMessages.js', {
    './accountSessions': { getAccountRevision: () => 0, isCurrentAccountRevision: revision => revision === 0 },
    '../lib/messageAvatar': avatars, '../lib/mediaUrl': { resolveMediaUrl: value => value },
    '../lib/messageReply': { replyFields: () => ({}) }, '../config/api': config,
    '@react-native-async-storage/async-storage': {}, '../lib/queryClient': {}, './queryOptions': {},
    '../lib/apiClient': { get: async () => ({ data: { items: [{ id: 1, user_id: 2, user: { name: 'Deniz', username: 'deniz2', role: 'psychologist', profile_image: 'profiles/deniz.jpg' }, message: 'Merhaba' }] } }) },
  });
  const page = await service.fetchMessagesPage({ conversationId: '10', myUserId: '3' });
  assert.equal(page.items[0].senderAvatar, 'https://api.duyona.com/public/storage/profiles/deniz.jpg');
  assert.equal(page.items[0].senderName, 'Deniz');
  assert.equal(page.items[0].senderUsername, 'deniz2');
  assert.equal(page.items[0].senderRole, 'psychologist');
  assert.equal(page.items[0].mine, false);
});

test('local conversation history is isolated for two accounts on the same device', async () => {
  const storage = new Map([['dm_local_messages_local-2-3', JSON.stringify([
    { senderId: '2', text: 'from account 2' },
    { senderId: '3', text: 'from account 3' },
  ])]]);
  const service = load('app/src/services/directMessages.js', {
    './accountSessions': { getAccountRevision: () => 0, isCurrentAccountRevision: revision => revision === 0 },
    '../lib/messageAvatar': avatars, '../lib/mediaUrl': { resolveMediaUrl: value => value },
    '../lib/messageReply': { replyFields: () => ({}) }, '../config/api': config,
    '@react-native-async-storage/async-storage': {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => { storage.set(key, value); },
    },
    '../lib/queryClient': {}, './queryOptions': {}, '../lib/apiClient': {},
  });
  const conversationId = 'local-2-3';
  await service.sendMessage({ conversationId, myUserId: '2', text: 'new message from account 2' });
  const second = await service.fetchMessagesPage({ conversationId, myUserId: '2' });
  const third = await service.fetchMessagesPage({ conversationId, myUserId: '3' });
  assert.deepEqual(second.items.map(item => item.text), ['from account 2', 'new message from account 2']);
  assert.deepEqual(third.items.map(item => item.text), ['from account 3']);
});

test('new group member picker renders the photo with an initials fallback', () => {
  let index = 0;
  const user = { id: 2, name: 'Deniz', profile_image: 'profiles/deniz.jpg' };
  const Screen = load('app/messages/create-group.jsx', {
    react: { ...React, useState: value => { const slot = index++; return [slot === 2 ? [user] : slot === 4 ? false : value, () => {}]; }, useEffect() {}, useRef: value => ({ current: value }) },
    'react-native': { ActivityIndicator: 'Spinner', FlatList: 'List', KeyboardAvoidingView: 'KeyboardAvoidingView', Platform: { OS: 'ios' }, StyleSheet: { create: s => s, flatten: require("react-native-web").StyleSheet.flatten }, Text: 'Text', TextInput: 'TextInput', TouchableOpacity: 'Button', View: 'View' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe' }, '@expo/vector-icons': { Ionicons: 'Icon' }, 'expo-router': { router: {} },
    '../components/SnakeLoader': { __esModule: true, default: 'Spinner' }, '../components/AvatarWithFallback': { __esModule: true, default: 'Avatar' }, '../components/SearchInput': { __esModule: true, default: 'Search' }, '../components/AppHeader': { __esModule: true, default: 'Header' },
    '../src/theme/header': {}, '../src/lib/feedback/store': {}, '../src/lib/apiClient': {}, '../src/services/directMessages': {}, '../src/lib/messageAvatar': avatars,
  }).default;
  function find(node, type) { if (!node || typeof node !== 'object') return null; if (Array.isArray(node)) return node.map(n => find(n, type)).find(Boolean); return node.type === type ? node : find(node.props?.children, type); }
  const list = find(Screen(), 'List');
  assert.ok(list);
  const row = list.props.renderItem({ item: user });
  const avatar = find(row, 'Avatar');
  assert.ok(avatar);
  assert.equal(avatar.props.uri, 'https://api.duyona.com/public/storage/profiles/deniz.jpg');
  assert.equal(avatar.props.label, 'Deniz');
  assert.equal(row.props.accessibilityRole, 'checkbox');
  assert.equal(row.props.accessibilityState.checked, false);
});
