const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const React = require('react');
const ts = require('typescript');
const { createRenderer } = require('./helpers/feed-render.cjs');

const file = 'app/components/LiveRoomExperience.tsx';
const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const declarations = new Map();
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.initializer) {
    declarations.set(node.name.getText(source), node.initializer.getText(source));
  }
  ts.forEachChild(node, visit);
}
visit(source);

function load(name, context = {}) {
  assert.ok(declarations.has(name), name);
  const { outputText } = ts.transpileModule(`module.exports = ${declarations.get(name)};`, {
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS },
  });
  const module = { exports: {} };
  vm.runInNewContext(outputText, { module, React, useCallback: fn => fn, ...context });
  return module.exports;
}

test('each new question counts once until the moderator opens the question panel', () => {
  let feed = { questions: [], unseen: 0 };
  const showQuestionRef = { current: false };
  const context = {
    normalizeQuestionEntry: load('normalizeQuestionEntry'),
    showQuestionRef,
    item: { userId: 1, username: 'Deniz' },
    setRoomQuestions: update => { feed = update(feed); },
    setShowQuestion() {},
    Animated: { timing: () => ({ start() {} }) },
    questionAnim: {},
  };
  const append = load('appendQuestionToFeed', context);
  const open = load('openQuestion', context);
  const close = load('closeQuestion', context);
  const question = { sender: 'Rumuz', userId: 2, question: 'Nasıl?', created_at: '12:30', client_question_id: 'question-2-first' };

  append(question);
  append({ ...question, id: 'server-echo' });
  append({ ...question, client_question_id: 'question-2-second' });
  assert.equal(feed.questions.length, 2);
  assert.equal(feed.unseen, 2);

  open();
  assert.equal(feed.unseen, 0);
  append({ ...question, client_question_id: 'question-2-third' });
  assert.equal(feed.questions.length, 3);
  assert.equal(feed.unseen, 0);

  close();
  append({ ...question, client_question_id: 'question-2-fourth' });
  append({ ...question, userId: 1, client_question_id: 'own-question' });
  assert.equal(feed.unseen, 1);
});

test('the Yönet badge includes unread questions and pending room requests', () => {
  const BottomBar = load('BottomBar', {
    useState: () => [false, () => {}],
    View: 'view', Text: 'text', TouchableOpacity: 'button', Ionicons: 'icon',
    styles: { composerUnreadBadgeText: 'badge-count' },
    ROOM_COLORS: {},
  });
  const render = unseenQuestionCount => BottomBar({
    isAdmin: true, recentChatMessages: [], joinRequestsCount: 1, micRequestsCount: 2, unseenQuestionCount,
  });
  const find = (node, predicate) => {
    if (!React.isValidElement(node)) return undefined;
    if (predicate(node)) return node;
    return React.Children.toArray(node.props.children).map(child => find(child, predicate)).find(Boolean);
  };
  for (const [questions, expected] of [[0, 3], [2, 5], [99, '99+']]) {
    const button = find(render(questions), node => node.props.accessibilityLabel?.startsWith('Masa yönetimi'));
    assert.equal(find(button, node => node.props.style === 'badge-count').props.children, expected);
    if (questions) assert.ok(button.props.accessibilityLabel.includes(`${questions} yeni soru`));
  }
});

test('the participant question modal shows the private notice and only their own questions', () => {
  const AskQuestionModal = load('AskQuestionModal', {
    useState: value => [value, () => {}], useEffect() {},
    useRef: current => ({ current }), useSafeAreaInsets: () => ({ bottom: 0 }),
    Platform: { OS: 'ios' }, styles: {}, formContainerStyle: style => style,
    SafeAreaView: 'safe-area', KeyboardAvoidingView: 'keyboard-view', View: 'view', Text: 'text',
    RoomSheetBackdrop: 'backdrop', RoomSheetHeader: 'header', ScrollView: 'scroll',
    TextInput: 'input', TouchableOpacity: 'button', Ionicons: 'icon',
  });
  const questions = [
    { id: '1', mine: true, message: 'Kendi sorum' },
    { id: '2', mine: false, message: 'Başkasının sorusu' },
  ];
  const flatten = node => React.isValidElement(node)
    ? [node, ...React.Children.toArray(node.props.children).flatMap(flatten)]
    : [node];
  const participant = flatten(AskQuestionModal({ questions, isAdmin: false }));
  assert.equal(participant.find(node => node?.type === 'header').props.subtitle, 'Sorunuzu sadece masa yöneticisi görecektir.');
  assert.ok(participant.includes('Kendi sorum'));
  assert.ok(!participant.includes("Başkasının sorusu"));
  const manager = flatten(AskQuestionModal({ questions, isAdmin: true }));
  assert.equal(manager.find(node => node?.type === 'header').props.subtitle, undefined);
  assert.ok(manager.includes("Başkasının sorusu"));
});

test('a new donation increments Yönet and Bağışlar once until the history opens', () => {
  const { roomDonationId, isAnonymousRoomDonation, mergeRoomDonationEntries } = createRenderer(390, 'Açık', {
    '../lib/apiClient': {},
  }).load('app/src/services/roomDonationHistory.js');
  let count = 0;
  let entries = [];
  const donationHistoryVisible = { current: false };
  const context = {
    roomDonationId, isAnonymousRoomDonation, mergeRoomDonationEntries,
    seenDonationNoticeIdsRef: { current: new Set() },
    donationHistoryVisible,
    item: { roomId: 'current' },
    currentRoom: {}, isAdmin: true,
    formatDonationEventDate: dateRaw => ({ dateRaw }),
    setLiveDonationEntries: update => { entries = update(entries); },
    setUnseenDonationCount: update => { count = typeof update === 'function' ? update(count) : update; },
    setShowDonationHistory() {}, showInfoBanner() {},
  };
  const receive = load('onDonationCreated', context);
  const openHistory = load('openDonationHistory', context);
  const payload = { id: 'store-1', roomId: 'current', donorName: 'Rumuz', amount: 50 };
  receive({ data: payload });
  receive({ data: { ...payload, id: 1 } });
  receive({ data: { ...payload, id: 'store-2', roomId: 'previous' } });
  assert.equal(count, 1);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].donorName, 'Rumuz');

  let stateRead = 0;
  const BottomBar = load('BottomBar', {
    useState: () => [++stateRead === 2, () => {}],
    View: 'view', Text: 'text', TouchableOpacity: 'button', Ionicons: 'icon',
    ScrollView: 'scroll', RoomSheetHeader: 'header', styles: {}, ROOM_COLORS: {},
  });
  const tree = BottomBar({
    isAdmin: true, recentChatMessages: [], joinRequestsCount: 1, unseenQuestionCount: 2,
    unseenDonationCount: count, onOpenDonationHistory: openHistory,
  });
  const find = (node, label) => {
    if (!React.isValidElement(node)) return undefined;
    if (node.props.accessibilityLabel === label) return node;
    return React.Children.toArray(node.props.children).map(child => find(child, label)).find(Boolean);
  };
  const management = find(tree, 'Masa yönetimi, 1 bekleyen istek, 2 yeni soru, 1 yeni bağış');
  assert.equal(management.props.children[0].props.children[1].props.children.props.children, 4);
  const donations = find(tree, 'Bağışlar, 1 yeni');
  assert.equal(donations.props.children[2].props.children, 1);
  donations.props.onPress();
  assert.equal(count, 0);
  receive({ data: { ...payload, id: 'store-3' } });
  assert.equal(entries.length, 2);
  assert.equal(count, 0);
});

test('donation history joins payment IDs and never replaces Rumuz with a real profile', () => {
  const { mergeRoomDonationEntries } = createRenderer(390, 'Açık', {
    '../lib/apiClient': {},
  }).load('app/src/services/roomDonationHistory.js');
  const paid = { id: 'store-12', donorName: 'Deniz', donorAvatar: 'photo.jpg', amount: 50 };
  const live = { id: 12, donorName: 'Rumuz', donorAvatar: 'old-photo.jpg', amount: 50 };
  const distinct = { id: 'paytr-12', donorName: 'Deniz', donorAvatar: 'photo.jpg', amount: 50 };
  const entries = mergeRoomDonationEntries([paid, distinct], [live, { ...live, id: 'old-opaque-id' }]);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].id, 'store-12');
  assert.equal(entries[0].donorName, 'Rumuz');
  assert.equal(entries[0].donorAvatar, '');
  assert.equal(entries[1].id, 'paytr-12');
  assert.equal(entries[1].donorName, 'Deniz');
});
