const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const { StyleSheet } = require('react-native-web');
const file = 'app/profile/mood-history.jsx';
const pickerFile = 'app/components/mood/MoodPicker.jsx';
const date = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const raw = (note = 'Bugünkü not', mood_key = 'good') => ({ id: 1, mood_key, note, recorded_on: date(), created_at: new Date().toISOString() });

function setup(component = 'default', props = {}, records = [], consent = { granted: true }, source = file) {
  const slots = [], effects = [], calls = [];
  let cursor = 0, tree;
  const hooks = { ...React,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], value => slots[i] = typeof value === 'function' ? value(slots[i]) : value]; },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useCallback: fn => fn, useMemo: fn => fn(), useEffect: fn => effects.push(fn),
  };
  class Value { setValue(v) { this.value = v; } interpolate() { return 1; } }
  const animation = { start() {}, stop() {} };
  const native = { StyleSheet, View: 'View', Text: 'Text', TextInput: 'Input', TouchableOpacity: 'Button', Pressable: 'Pressable', ScrollView: 'Scroll', ActivityIndicator: 'Spinner', RefreshControl: 'Refresh', KeyboardAvoidingView: 'Keyboard', Platform: { OS: 'ios' }, Keyboard: { addListener: () => ({ remove() {} }) }, Animated: { Value, View: 'AnimatedView', Text: 'AnimatedText', timing: () => animation, spring: () => animation, parallel: () => animation, sequence: () => animation, loop: () => animation }, Easing: { out: x => x, inOut: x => x }, useWindowDimensions: () => ({ width: 390, height: 844 }) };
  Object.assign(native.Animated, { ScrollView: 'Scroll', divide: () => new Value(), multiply: () => new Value(), event: (_, config) => config.listener });
  const mocks = { react: hooks, 'react-native': native,
    'expo-router': { router: { back() {}, push: target => calls.push(['push', target]) } }, 'expo-haptics': { ImpactFeedbackStyle: { Medium: 'medium' }, impactAsync: async () => {}, selectionAsync: async () => { calls.push(['haptic']); } },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Ellipse: 'Ellipse', G: 'G', RadialGradient: 'RadialGradient', Stop: 'Stop' },
    '../components/SnakeLoader': { __esModule: true, default: 'Spinner' }, '../components/SnakeRefreshControl': { __esModule: true, default: 'Refresh' }, '../components/AppHeader': { __esModule: true, default: 'Header' }, '../components/HealthConsentGate': { __esModule: true, default: 'ConsentGate' }, '../components/AppModal': { __esModule: true, default: 'Modal' }, '../components/ExpertReferralModal': { __esModule: true, default: 'Experts' }, '../components/mood/MoodPicker': { __esModule: true, default: 'Picker' }, '../components/mood/MoodVisuals': { __esModule: true, default: 'Sphere', MonthSphere: 'MonthSphere', MoodSwatch: 'Swatch' }, './MoodVisuals': { __esModule: true, default: 'Sphere', SPHERE_SIZE: 204 },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => calls.push(['alert', ...args]) } },
    '../src/services/directMessages': { fetchCurrentUser: async () => ({ id: 7 }), openOrCreateConversation: async ({ myUserId, targetUser }) => { if (targetUser.broken) throw Error('network'); calls.push(['chat', myUserId, targetUser.id]); return { id: 55 }; } },
    '../src/lib/apiClient': { __esModule: true, default: {
      get: async endpoint => { if (endpoint === '/health-consent') { if (!consent) throw Error('network'); return { data: consent }; } calls.push(['get', endpoint]); return { data: { items: records } }; },
      post: async (endpoint, body) => { calls.push(['post', endpoint, body]); return { data: { item: { ...raw(), ...body } } }; },
    } },
  };
  function load(f, extra = '') { const mod = { exports: {} }; const { code } = babel.transformSync(fs.readFileSync(f, 'utf8') + extra, { filename: f, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }); vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(n => n in mocks ? mocks[n] : n.startsWith('.') ? load(path.resolve(path.dirname(f), n + (path.extname(n) ? '' : '.js'))) : require(n), mod, mod.exports); return mod.exports; }
  const module = load(source, source === file ? '\nexport { LogMoodModal, MonthOrbs, calcStreak, normalizeEntries };' : '');
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(node.props?.children !== undefined ? find(predicate, node.props.children) : [])];
  const render = () => { cursor = 0; tree = module[component](props); return tree; };
  // Kanca kullanmayan alt parcalari acar.
  const open = name => { const node = find(n => n.type?.name === name)[0]; return node && node.type(node.props); };
  render();
  return { open, lib: f => load(f), module, calls, find, render, props, runEffects: () => effects.splice(0).forEach(fn => fn()), flush: async () => { await new Promise(resolve => setImmediate(resolve)); render(); } };
}

test('history loading, today update, refresh and monthly orbs keep their actions', async () => {
  const h = setup('default', {}, [raw()]);
  assert.equal(h.find(n => n.type === 'Header').length, 1);
  h.runEffects(); await h.flush();
  assert.deepEqual(h.calls[0], ['get', '/mood-entries']);
  assert.equal(h.find(n => n.type === 'Picker').length, 0);
  const today = h.find(n => n.props.accessibilityLabel === 'Bugünkü ruh hali kaydını güncelle', h.open('TodayMood'))[0];
  today.props.onPress(); h.render();
  let modal = h.find(n => n.type?.name === 'LogMoodModal')[0];
  assert.equal(modal.props.visible, true); assert.equal(modal.props.todayEntry.note, 'Bugünkü not');
  await modal.props.onSave('calm', 'Güncellenen not'); h.render();
  assert.equal(h.calls[1][1], '/mood-entries'); assert.equal(h.calls[1][2].mood_key, 'calm'); assert.equal(h.calls[1][2].recorded_on, date());
  modal = h.find(n => n.type?.name === 'LogMoodModal')[0];
  assert.equal(modal.props.visible, false); assert.equal(modal.props.todayEntry.note, 'Güncellenen not');
  assert.equal(h.find(n => n.type?.name === 'HistoryList').length, 0);
  const orbs = h.find(n => n.type?.name === 'MonthOrbs')[0];
  assert.equal(orbs.props.entries.length, 1);
  h.find(n => n.type === 'Scroll')[0].props.refreshControl.props.onRefresh(); await h.flush();
  assert.equal(h.calls.filter(c => c[0] === 'get').length, 2);
});

test('mood selection needs only a mood; note is optional and saved trimmed', () => {
  const saved = [];
  const h = setup('LogMoodModal', { visible: true, todayEntry: null, saving: false, onClose() {}, onSave: (...args) => saved.push(args) });
  const save = () => h.find(n => n.type === 'Button' && Array.isArray(n.props.style) && n.props.disabled !== undefined)[0];
  assert.equal(save().props.disabled, true);
  h.find(n => n.type === 'Button' && n.props.accessibilityLabel?.startsWith('İyi.'))[0].props.onPress();
  h.render(); assert.equal(save().props.disabled, false);
  h.find(n => n.type === 'Input')[0].props.onChangeText('  Kısa not  '); h.render();
  assert.equal(save().props.disabled, false); save().props.onPress(); assert.deepEqual(saved, [['good', 'Kısa not']]);
  h.props.saving = true; h.render(); assert.equal(save().props.disabled, true);
});

test('monthly orb opens the month list and an entry opens the detail sheet', () => {
  const h = setup('MonthOrbs', { entries: [{ id: 1, date: date(), moodKey: 'good', note: 'Not', ts: Date.now() }] });
  h.runEffects(); h.render();
  assert.equal(h.find(n => n.type?.name === 'MonthDetailModal')[0].props.month, null);
  h.find(n => n.type?.name === 'MonthOrb')[0].props.onPress(); h.render();
  const month = h.find(n => n.type?.name === 'MonthDetailModal')[0];
  assert.equal(month.props.month.list.length, 1);
  month.props.onClose(); h.render();
  assert.equal(h.find(n => n.type?.name === 'MonthDetailModal')[0].props.month, null);
});

test('mood records stay closed until explicit consent is given', async () => {
  for (const consent of [{ granted: false, title: 'Başlık', text: 'Metin' }, null]) {
    const h = setup('default', {}, [raw()], consent);
    h.runEffects(); await h.flush();
    const gate = h.find(n => n.type === 'ConsentGate');
    assert.equal(gate.length, 1); assert.equal(gate[0].props.consent, consent);
    assert.equal(h.calls.length, 0);
    if (consent) { consent.granted = true; await gate[0].props.onChange(); await h.flush(); assert.equal(h.find(n => n.type === 'ConsentGate').length, 0); assert.deepEqual(h.calls, [['get', '/mood-entries']]); }
  }
});

test('without an entry today the picked mood goes to the note sheet and is saved once', async () => {
  const h = setup();
  h.runEffects(); await h.flush();
  assert.equal(h.find(n => n.type?.name === 'TodayMood').length, 0);
  h.find(n => n.type === 'Picker')[0].props.onContinue('low'); h.render();
  const modal = h.find(n => n.type?.name === 'LogMoodModal')[0];
  assert.equal(modal.props.visible, true); assert.equal(modal.props.pickedMoodKey, 'low'); assert.equal(modal.props.todayEntry, null);
  await modal.props.onSave('low', ''); h.render();
  assert.deepEqual(h.calls.filter(c => c[0] === 'post').map(c => c[2].mood_key), ['low']);
  assert.equal(h.find(n => n.type === 'Picker').length, 0);
  assert.equal(h.find(n => n.type?.name === 'TodayMood')[0].props.entry.moodKey, 'low');
});

test('note sheet for a picked mood needs no second choice', () => {
  const saved = [];
  const h = setup('LogMoodModal', { visible: true, todayEntry: null, pickedMoodKey: 'anxious', saving: false, onClose() {}, onSave: (...args) => saved.push(args) });
  assert.equal(h.find(n => n.props.children === 'Harika').length, 0);
  const save = h.find(n => n.type === 'Button' && n.props.disabled !== undefined).at(-1);
  assert.equal(save.props.disabled, false); save.props.onPress(); assert.deepEqual(saved, [['anxious', '']]);
});

test('only hard days offer rooms and experts, and both open the right place', async () => {
  const label = (node, text, h) => h.find(n => n.type === 'Button' && h.find(c => c.type === 'Text' && c.props.children === text, n).length, node);
  for (const mood of ['great', 'good', 'calm', 'tired']) {
    const h = setup('default', {}, [raw('', mood)]); h.runEffects(); await h.flush();
    assert.equal(label(h.open('TodayMood'), 'Uzmana yaz', h).length, 0, mood);
  }
  for (const mood of ['low', 'anxious']) {
    const h = setup('default', {}, [raw('', mood)]); h.runEffects(); await h.flush();
    label(h.open('TodayMood'), 'Sohbetlere bak', h)[0].props.onPress();
    assert.deepEqual(h.calls.at(-1), ['push', '/rooms']);
    label(h.open('TodayMood'), 'Uzmana yaz', h)[0].props.onPress(); await h.flush();
    const experts = h.find(n => n.type === 'Experts')[0];
    assert.equal(experts.props.visible, true); assert.equal(experts.props.excludeId, 7);
    await experts.props.onSelect({ id: 9, broken: true }); h.render();
    assert.equal(h.calls.at(-1)[0], 'alert'); assert.equal(h.find(n => n.type === 'Experts')[0].props.visible, true);
    await experts.props.onSelect({ id: 8, name: 'Uzman' }); h.render();
    const [kind, target] = h.calls.at(-1);
    assert.equal(kind, 'push'); assert.equal(target.pathname, '/messages/chat');
    assert.equal(target.params.conversationId, '55'); assert.equal(target.params.targetUserId, '8'); assert.equal(target.params.myUserId, '7');
    assert.equal(h.find(n => n.type === 'Experts')[0].props.visible, false);
  }
});

test('last seven days end today and only written days open', async () => {
  const h = setup('default', {}, [raw()]); h.runEffects(); await h.flush();
  const days = h.open('LastDays').props.children;
  assert.equal(days.length, 7);
  assert.deepEqual(days.map(n => n.type), [...Array(6).fill('View'), 'Button']);
  assert.equal(h.find(n => n.type === 'Text', days[6])[0].props.children, 'Bugün');
  days[6].props.onPress(); h.render();
  assert.equal(h.find(n => n.type?.name === 'EntryDetailModal')[0].props.entry.moodKey, 'good');
});

test('swiping or tapping beside the sphere changes the mood and stops at both ends', () => {
  const picked = [], moves = [];
  const h = setup('default', { width: 390, scrollX: { setValue() {} }, past: [], onContinue: key => picked.push(key) }, [], undefined, pickerFile);
  const scroll = () => h.find(n => n.type === 'Scroll')[0];
  const go = () => h.find(n => n.type === 'Button')[0].props.onPress();
  const press = id => h.find(n => n.props.testID === id)[0].props.onPress();
  assert.deepEqual(scroll().props.contentOffset, { x: 1170, y: 0 });
  go(); assert.deepEqual(picked, ['calm']);
  scroll().props.ref.current = { scrollTo: ({ x }) => moves.push(x) };
  press('mood-next-calm'); press('mood-prev-calm'); press('mood-prev-low'); press('mood-next-great');
  assert.deepEqual(moves, [1560, 780]);
  for (const [x, key] of [[0, 'low'], [390, 'anxious'], [780, 'tired'], [1170, 'calm'], [1560, 'good'], [1950, 'great'], [2100, 'great'], [-40, 'low'], [600, 'tired']]) {
    scroll().props.onScroll({ nativeEvent: { contentOffset: { x } } }); h.render(); go();
    assert.equal(picked.at(-1), key, String(x));
  }
  const adjustable = h.find(n => n.props.accessibilityRole === 'adjustable')[0];
  assert.equal(adjustable.props.accessibilityValue.text, 'Yorgun');
  moves.length = 0; adjustable.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } });
  assert.deepEqual(moves, [1170]);
});

test('month counts, recent colours and streak text', () => {
  const { MOODS, PICK_ORDER, countMoods, recentMoods, streakText } = setup('default', { width: 390, scrollX: { setValue() {} }, past: [], onContinue() {} }, [], undefined, pickerFile).lib('app/src/lib/moods.js');
  assert.deepEqual([...PICK_ORDER].map(m => m.key).sort(), MOODS.map(m => m.key).sort());
  const entry = (moodKey, day) => ({ moodKey, date: `2026-12-${String(day).padStart(2, '0')}` });
  assert.deepEqual(countMoods([entry('good', 1), entry('calm', 2), entry('calm', 3), entry('yok', 4)]).map(c => [c.mood.key, c.count]), [['calm', 2], ['good', 1]]);
  const now = new Date('2026-12-28T12:00:00').getTime();
  assert.deepEqual(recentMoods([entry('great', 28), entry('good', 27), entry('low', 5), { moodKey: 'tired', date: '2026-10-01' }], '2026-12-28', now).map(m => m.key), ['good', 'low']);
  assert.equal(streakText(0, false, 4), 'Bugün başlayabilirsin'); assert.equal(streakText(1, false, 4), 'Dün yazdın');
  assert.equal(streakText(1, true, 1), 'Bugün başladın'); assert.equal(streakText(1, true, 4), 'Bugün yeniden başladın'); assert.equal(streakText(5, true, 9), '5 gündür yazıyorsun');
});
