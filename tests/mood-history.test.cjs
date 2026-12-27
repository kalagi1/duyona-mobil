const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const { StyleSheet } = require('react-native-web');
const file = 'app/profile/mood-history.jsx';
const date = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const raw = (note = 'Bugünkü not') => ({ id: 1, mood_key: 'good', note, recorded_on: date(), created_at: new Date().toISOString() });

function setup(component = 'default', props = {}, records = [], consent = { granted: true }) {
  const slots = [], effects = [], calls = [];
  let cursor = 0, tree;
  const hooks = { ...React,
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], value => slots[i] = typeof value === 'function' ? value(slots[i]) : value]; },
    useRef(initial) { const i = cursor++; return slots[i] ||= { current: initial }; },
    useCallback: fn => fn, useMemo: fn => fn(), useEffect: fn => effects.push(fn),
  };
  class Value { setValue() {} interpolate() { return 1; } }
  const animation = { start() {}, stop() {} };
  const native = { StyleSheet, View: 'View', Text: 'Text', TextInput: 'Input', TouchableOpacity: 'Button', Pressable: 'Pressable', ScrollView: 'Scroll', ActivityIndicator: 'Spinner', RefreshControl: 'Refresh', KeyboardAvoidingView: 'Keyboard', Platform: { OS: 'ios' }, Keyboard: { addListener: () => ({ remove() {} }) }, Animated: { Value, View: 'AnimatedView', Text: 'AnimatedText', timing: () => animation, spring: () => animation, parallel: () => animation, sequence: () => animation, loop: () => animation }, Easing: { out: x => x, inOut: x => x } };
  const mocks = { react: hooks, 'react-native': native,
    'expo-router': { router: { back() {} } }, 'expo-haptics': { ImpactFeedbackStyle: { Medium: 'medium' }, impactAsync: async () => {} },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 44, bottom: 34 }) },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'react-native-svg': { __esModule: true, default: 'Svg', Circle: 'Circle', Defs: 'Defs', Ellipse: 'Ellipse', G: 'G', RadialGradient: 'RadialGradient', Stop: 'Stop' },
    '../components/SnakeLoader': { __esModule: true, default: 'Spinner' }, '../components/SnakeRefreshControl': { __esModule: true, default: 'Refresh' }, '../components/AppHeader': { __esModule: true, default: 'Header' }, '../components/HealthConsentGate': { __esModule: true, default: 'ConsentGate' }, '../components/AppModal': { __esModule: true, default: 'Modal' }, '../components/TurkishUppercaseText': { __esModule: true, default: 'Text' },
    '../src/lib/apiClient': { __esModule: true, default: {
      get: async endpoint => { if (endpoint === '/health-consent') { if (!consent) throw Error('network'); return { data: consent }; } calls.push(['get', endpoint]); return { data: { items: records } }; },
      post: async (endpoint, body) => { calls.push(['post', endpoint, body]); return { data: { item: { ...raw(), ...body } } }; },
    } },
  };
  function load(f, extra = '') { const mod = { exports: {} }; const { code } = babel.transformSync(fs.readFileSync(f, 'utf8') + extra, { filename: f, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }); vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(n => n in mocks ? mocks[n] : n.startsWith('.') ? load(path.resolve(path.dirname(f), n + (path.extname(n) ? '' : '.js'))) : require(n), mod, mod.exports); return mod.exports; }
  const module = load(file, '\nexport { LogMoodModal, MonthOrbs, calcStreak, normalizeEntries };');
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(node.props?.children !== undefined ? find(predicate, node.props.children) : [])];
  const render = () => { cursor = 0; tree = module[component](props); return tree; };
  render();
  return { module, calls, find, render, props, runEffects: () => effects.splice(0).forEach(fn => fn()), flush: async () => { await new Promise(resolve => setImmediate(resolve)); render(); } };
}

test('history loading, today update, refresh and monthly orbs keep their actions', async () => {
  const h = setup('default', {}, [raw()]);
  assert.equal(h.find(n => n.type === 'Header').length, 1);
  h.runEffects(); await h.flush();
  assert.deepEqual(h.calls[0], ['get', '/mood-entries']);
  const today = h.find(n => n.props.accessibilityLabel === 'Bugünkü ruh hali kaydını güncelle')[0];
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
  h.find(n => n.type === 'Button' && n.props.children?.some?.(c => c?.type === 'Text' && c.props.children === 'İyi'))[0].props.onPress();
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
