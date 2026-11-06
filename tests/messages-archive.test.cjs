const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

// Exercise actual screen JSX and handlers; isolate native UI, storage and network.
function screen(file, initialState, storage = new Map()) {
  const state = [...initialState], calls = [], alerts = [], managed = [];
  let slot = 0;
  const Header = Object.assign(() => null, { IconButton: 'HeaderIcon' });
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState(initial) {
        const index = slot++;
        if (!(index in state)) state[index] = initial;
        return [state[index], next => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
      },
      useMemo: fn => fn(), useCallback: fn => fn, useEffect() {}, useRef: value => ({ current: value }),
    },
    'expo-router': { router: { push: value => calls.push(value), dismissTo: value => calls.push(value) } },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'react-native-safe-area-context': { SafeAreaView: RN.View, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '@react-native-async-storage/async-storage': { getItem: async key => storage.get(key), setItem: async (key, value) => { storage.set(key, value); } },
    '../src/lib/safeNavigation': { useFocusEffect() {} },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../components/AppHeader': { __esModule: true, default: Header },
    '../components/MenuBottomSheet': { __esModule: true, default: 'Sheet' },
    '../components/MessageConversationRow': { __esModule: true, default: 'ConversationRow' },
    '../components/CreateGroupButton': { __esModule: true, default: 'CreateGroup' },
    '../components/SearchInput': { __esModule: true, default: 'Search' },
    '../components/TurkishUppercaseText': { __esModule: true, default: 'Uppercase' },
    '../components/MainTabRedirect': { __esModule: true, default: 'MainTabRedirect' },
    '../src/services/conversationPins': { getPinnedConversations: (list, ids) => list.filter(item => ids.includes(String(item.id))) },
    '../src/services/directMessages': { deleteConversation: async id => managed.push(['delete', id]), markConversationRead: async id => managed.push(['read', id]) },
  });
  const Screen = r.load(file).default;
  function render() {
    slot = 0;
    const nodes = [];
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      nodes.push(node);
      walk(node.props.children);
      walk(node.props.rightContent);
    }
    const root = Screen({ embedded: true });
    walk(typeof root.type === 'function' ? root.type(root.props) : root);
    return nodes;
  }
  function action(label) {
    return render().find(node => node.props.onPress && text(node.props.children).includes(label));
  }
  return { render, action, state, calls, alerts, managed, storage };
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  return React.isValidElement(node) ? text(node.props.children) : typeof node === 'string' ? node : '';
}
const conversation = { id: '7', participant: { id: '2', name: 'Deniz' }, unreadCount: 2 };
const other = { id: '8', participant: { id: '3', name: 'Ece' } };
function messages(archived = [], storage) {
  return screen('app/messages/index.jsx', [{ id: '1' }, false, false, [conversation, other], [], false, '', true, false, 0, [], archived, conversation], storage);
}

test('messages has exactly one archive entry, including when the options menu is open', () => {
  const r = messages();
  const entries = r.render().filter(node => node.props.icon === 'archive-outline' || text(node.props.children) === 'Sohbet Arşivi');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].props.accessibilityLabel, 'Arşivlenmiş sohbetleri aç');
  entries[0].props.onPress();
  assert.deepEqual(r.calls, ['/messages/archive']);
  assert.equal(r.state[7], false, 'menu closes');
});

test('archive and restore preserve other conversations and allow opening the restored chat', async () => {
  const storage = new Map();
  const inbox = messages(['8'], storage);
  inbox.action('Arşivle').props.onPress();
  assert.deepEqual(JSON.parse(storage.get('dm_archived_conversations')), ['7', '8']);
  assert.equal(inbox.render().filter(node => node.type === 'ConversationRow').length, 0);
  const archive = screen('app/messages/archive.jsx', [{ id: '1' }, false, false, [conversation, other], ['7', '8'], [], conversation], storage);
  assert.equal(archive.render().filter(node => node.type === 'ConversationRow').length, 2);
  archive.render().find(node => node.type === 'ConversationRow' && node.props.item.id === '7').props.onPress();
  assert.equal(archive.calls[0].pathname, '/messages/chat');
  assert.equal(archive.calls[0].params.conversationId, '7');
  await archive.action('Arşivden Çıkar').props.onPress();
  assert.deepEqual(JSON.parse(storage.get('dm_archived_conversations')), ['8']);
  assert.deepEqual(archive.render().filter(node => node.type === 'ConversationRow').map(node => node.props.item.id), ['8']);
  const restored = messages(JSON.parse(storage.get('dm_archived_conversations')), storage);
  const rows = restored.render().filter(node => node.type === 'ConversationRow');
  assert.deepEqual(rows.map(node => node.props.item.id), ['7']);
  rows[0].props.onPress();
  assert.equal(restored.calls[0].params.conversationId, '7');
});

test('read and archived delete actions retain their existing behavior', async () => {
  const inbox = messages();
  await inbox.action('Okundu Olarak İşaretle').props.onPress();
  assert.deepEqual(inbox.managed, [['read', '7']]);
  assert.equal(inbox.state[3][0].unreadCount, 0);
  const archive = screen('app/messages/archive.jsx', [null, false, false, [conversation, other], ['7', '8'], [], conversation]);
  archive.action('Sil').props.onPress();
  assert.equal(archive.managed.length, 0, 'deletion waits for confirmation');
  await archive.alerts[0][2].find(button => button.text === 'Sil').onPress();
  assert.deepEqual(archive.managed, [['delete', '7']]);
  assert.deepEqual(JSON.parse(archive.storage.get('dm_archived_conversations')), ['8']);
  assert.deepEqual(archive.render().filter(node => node.type === 'ConversationRow').map(node => node.props.item.id), ['8']);
});
