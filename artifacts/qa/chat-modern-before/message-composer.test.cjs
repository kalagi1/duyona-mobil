const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const RN = require('react-native-web');
const { createRenderer } = require('./helpers/feed-render.cjs');

test('composer grows, scrolls at the cap, shrinks and resets across screen and text sizes', () => {
  for (const windowHeight of [568, 844]) for (const fontScale of [1, 2]) {
    let contentHeight = 44;
    const r = createRenderer(320, 'Açık', {
      react: { ...React, useState: () => [contentHeight, value => { contentHeight = value; }] },
      'react-native': { ...RN, useWindowDimensions: () => ({ height: windowHeight, fontScale }) },
    });
    const Input = r.load('app/components/MessageComposerInput.jsx').default;
    const render = value => Input({ value });
    const style = node => RN.StyleSheet.flatten(node.props.style);
    let node = render('İlk satır');
    assert.equal(node.props.multiline, true);
    assert.equal(node.props.submitBehavior, 'newline');
    assert.equal(node.props.scrollEnabled, false);
    node.props.onContentSizeChange({ nativeEvent: { contentSize: { height: 100 } } });
    node = render('Birinci satır\nİkinci satır\nÜçüncü satır');
    assert.equal(style(node).height, 100);
    node.props.onContentSizeChange({ nativeEvent: { contentSize: { height: 900 } } });
    node = render('Çok uzun metin '.repeat(100));
    assert.equal(style(node).height, style(node).maxHeight);
    assert.equal(node.props.scrollEnabled, true);
    node.props.onContentSizeChange({ nativeEvent: { contentSize: { height: 44 } } });
    node = render('Kısa');
    assert.equal(style(node).height, style(node).minHeight);
    assert.equal(node.props.scrollEnabled, false);
    node.props.onContentSizeChange({ nativeEvent: { contentSize: { height: 900 } } });
    node = render('');
    assert.equal(style(node).height, style(node).minHeight);
    assert.equal(node.props.scrollEnabled, false);
  }
});

function chat(isGroup = true, failSend = false) {
  const source = fs.readFileSync('app/messages/chat.jsx', 'utf8');
  const names = [...source.matchAll(/const \[(\w+),\s*\w+\] = useState\(/g)].map(match => match[1]);
  const state = { isInitialLoading: false }, refs = [], effects = [], listeners = new Map(), sent = [];
  let slot = 0, refSlot = 0;
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState(initial) { const key = names[slot++]; if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial; return [state[key], value => { state[key] = typeof value === 'function' ? value(state[key]) : value; }]; },
      useRef(initial) { const index = refSlot++; return refs[index] || (refs[index] = { current: initial }); },
      useMemo: fn => fn(), useCallback: fn => fn, useEffect: fn => effects.push(fn),
    },
    'react-native': { ...RN, KeyboardAvoidingView: 'KeyboardAvoidingView', Platform: { OS: 'ios' }, Keyboard: { addListener: (event, callback) => { listeners.set(event, callback); return { remove: () => listeners.delete(event) }; } } },
    'expo-router': { router: {}, useLocalSearchParams: () => ({ conversationId: '77', myUserId: '3', isGroup: isGroup ? '1' : '0', targetName: 'Grup' }) },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 47, bottom: 34 }) },
    '../src/lib/safeNavigation': { useFocusEffect() {} },
    '../../modules/stories/viewer/StoryReplyCard': { __esModule: true, default: 'StoryReplyCard' },
    '../components/MessageComposerInput': { __esModule: true, default: 'ComposerInput' },
    '../components/AppHeader': { __esModule: true, default: Object.assign(() => null, { IconButton: 'HeaderButton' }) },
    '../components/MenuBottomSheet': { __esModule: true, default: 'Menu' },
    '../components/AppModal': { __esModule: true, default: 'Modal' },
    '../components/SwipeDeleteMessage': { __esModule: true, default: 'Swipe' },
    '../components/GroupMessageRow': { __esModule: true, default: 'GroupRow' },
    '../components/VoiceMessage': { VoiceMessage: 'Voice', VoiceRecorderButton: 'Recorder' },
    'expo-image-picker': {}, '../src/lib/feedback/store': {}, '../src/lib/reportNavigation': {},
    '../src/services/conversationPins': {}, '../src/lib/optimizeImageUpload': {}, '../src/lib/blockedUsers': {},
    '../src/lib/queryClient': {}, '../src/services/queryOptions': {}, '../src/services/ablyClient': {},
    '../src/services/directMessages': { toAbsoluteMedia: value => value, formatMessageTime: () => '', formatLastSeenLabel: () => '', sendMessage: async draft => { sent.push(draft); if (failSend) throw Error('offline'); return { id: '123', text: draft.text, mine: true }; } },
  });
  const Screen = r.load('app/messages/chat.jsx').default;
  function render() {
    slot = 0; refSlot = 0; effects.length = 0;
    const tree = Screen(), nodes = [];
    function walk(node) {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!React.isValidElement(node)) return;
      nodes.push(node); walk(node.props.children);
      if (node.props.renderIdle) walk(node.props.renderIdle(null));
    }
    walk(tree);
    return { tree, nodes, input: nodes.find(node => node.type === 'ComposerInput'), send: nodes.find(node => node.props.accessibilityLabel === 'Mesajı gönder') };
  }
  return { render, state, effects, listeners, sent };
}

test('iOS keyboard show/hide preserves draft and adjusts bottom safe area without shrinking composer', () => {
  const r = chat();
  let view = r.render();
  const cleanup = r.effects.find(fn => fn.toString().includes('keyboardWillShow'))();
  assert.equal(view.tree.props.behavior, 'padding');
  view.input.props.onChangeText('Korunan taslak\nİkinci satır');
  function section(nodes) { return nodes.find(node => RN.StyleSheet.flatten(node.props.style)?.paddingTop === 5); }
  assert.equal(RN.StyleSheet.flatten(section(view.nodes).props.style).paddingBottom, 34);
  for (let i = 0; i < 3; i++) {
    r.listeners.get('keyboardWillShow')();
    view = r.render();
    assert.equal(view.input.props.value, 'Korunan taslak\nİkinci satır');
    assert.equal(RN.StyleSheet.flatten(section(view.nodes).props.style).paddingBottom, 6);
    assert.equal(RN.StyleSheet.flatten(section(view.nodes).props.style).flexShrink, 0);
    r.listeners.get('keyboardWillHide')();
    view = r.render();
    assert.equal(RN.StyleSheet.flatten(section(view.nodes).props.style).paddingBottom, 34);
  }
  cleanup();
  assert.equal(r.listeners.size, 0);
});

for (const isGroup of [true, false]) test(`${isGroup ? 'group' : 'direct'} chat sends the entire multiline draft and clears composer`, async () => {
  const r = chat(isGroup);
  const longText = 'İlk satır\n' + 'Uzun Türkçe mesaj ğüşiöç '.repeat(100) + '\nSon satır';
  r.render().input.props.onChangeText(longText);
  let view = r.render();
  assert.equal(view.send.props.disabled, false);
  const previous = global.requestAnimationFrame;
  global.requestAnimationFrame = fn => fn();
  try { await view.send.props.onPress(); } finally { global.requestAnimationFrame = previous; }
  assert.equal(r.sent[0].text, longText);
  assert.equal(r.sent[0].conversationId, '77');
  view = r.render();
  assert.equal(view.input.props.value, '');
  assert.equal(view.send.props.disabled, true);
  assert.equal(r.state.messages[0].text, longText);
});

test('failed send retains full multiline text in the retryable message', async () => {
  const r = chat(true, true);
  const longText = 'Taslak\n' + 'mesaj '.repeat(150);
  r.render().input.props.onChangeText(longText);
  const previous = global.requestAnimationFrame;
  global.requestAnimationFrame = fn => fn();
  try { await r.render().send.props.onPress(); } finally { global.requestAnimationFrame = previous; }
  assert.equal(r.state.messages[0].status, 'failed');
  assert.equal(r.state.messages[0].draft.text, longText.trim());
});
