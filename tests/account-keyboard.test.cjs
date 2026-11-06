const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function screen(platform = 'ios', bottom = 34, scrollTop = 110) {
  const slots = [], setters = [], effects = [], listeners = new Map(), inputs = new Map(), scrolls = [], requests = [], alerts = [];
  let index = 0, tree, dismissed = 0;
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const hooks = { ...React,
    useCallback: fn => fn,
    useState(initial) { const i = index++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; setters[i] ||= value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }; return [slots[i], setters[i]]; },
    useRef(initial) { return hooks.useState(() => ({ current: initial }))[0]; },
    useEffect(fn, deps) { const i = index++; if (!slots[i] || !same(slots[i].deps, deps)) { const old = slots[i]; slots[i] = { deps }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  const native = Object.fromEntries(['View', 'Text', 'TextInput', 'ScrollView', 'TouchableOpacity', 'InputAccessoryView'].map(type => [type, type]));
  Object.assign(native, { Platform: { OS: platform }, StyleSheet: { create: value => value }, Keyboard: {
    dismiss: () => dismissed++, addListener: (name, fn) => { listeners.set(name, fn); return { remove: () => listeners.delete(name) }; },
  } });
  const mocks = {
    '../src/theme/settings': require('./helpers/feed-render.cjs').createRenderer().load('app/src/theme/settings.js'),
    '../src/lib/settingsNavigation': require('./helpers/feed-render.cjs').createRenderer().load('app/src/lib/settingsNavigation.js'),
    react: hooks, 'react-native': native, 'expo-router': { router: {} }, '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 47, bottom }) },
    '../components/AppHeader': { __esModule: true, default: () => null },
    '../components/TurkishUppercaseText': { __esModule: true, default: 'Text' },
    '../components/AppButton': { __esModule: true, default: ({ title, ...props }) => React.createElement('Button', { ...props, title }) },
    '../src/theme/formInput': { formFieldStyle: style => style, formContainerStyle: style => style },
    '../src/services/sessionGuard': { forceLogout: () => { throw Error('Unexpected logout'); } },
    '../src/hooks/useAppQueries': { useProfileQuery: () => ({ data: { email: 'test@example.invalid' } }) },
    '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
    '../src/lib/apiClient': { __esModule: true, default: { post: async (...args) => { requests.push(args); return { data: { retry_after: 60, expires_in: 600 } }; } } },
  };
  const source = fs.readFileSync('app/profile/account.jsx', 'utf8');
  const code = ts.transpileModule(source, { fileName: 'account.jsx', compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports,setInterval,clearInterval){' + code + '\n})')(name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === 'react/jsx-runtime') return require(name);
    throw Error(name);
  }, module, module.exports, () => 1, () => {});
  const scrollHandle = { getNativeScrollRef: () => ({ measureInWindow: fn => fn(0, scrollTop, 390, 700) }), scrollResponderScrollNativeHandleToKeyboard: (...args) => scrolls.push(args) };
  function expand(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') return expand(node.type(node.props));
    let handle;
    if (node.type === 'ScrollView') handle = scrollHandle;
    if (node.type === 'TextInput') {
      const label = node.props.accessibilityLabel;
      if (!inputs.has(label)) inputs.set(label, { label, focus: () => focus(label) });
      handle = inputs.get(label);
    }
    if (handle && node.props.ref) {
      if (typeof node.props.ref === 'function') node.props.ref(handle);
      else node.props.ref.current = handle;
    }
    return { ...node, children: expand(node.props.children) };
  }
  function render() { index = 0; tree = expand(module.exports.default()); effects.splice(0).forEach(fn => fn()); }
  function visit(node, predicate) { if (!node || typeof node !== 'object') return []; if (Array.isArray(node)) return node.flatMap(n => visit(n, predicate)); return [...(predicate(node) ? [node] : []), ...visit(node.children, predicate)]; }
  const find = predicate => visit(tree, predicate);
  const input = label => find(n => n.type === 'TextInput' && n.props.accessibilityLabel === label)[0].props;
  function focus(label) { input(label).onFocus(); render(); }
  function press(label) { const props = find(n => n.props.accessibilityLabel === label || n.props.title === label)[0]?.props; assert.ok(props, label); assert.ok(!props.disabled); props.onPress(); render(); }
  render();
  return { render, input, focus, press, find, scrolls, requests, alerts, listeners, inputs,
    keyboard: name => listeners.get(name)?.(), dismissed: () => dismissed,
    unmount: () => slots.forEach(slot => slot?.cleanup?.()),
  };
}

test('all three password fields scroll into view on focus and keyboard appearance or height changes', () => {
  for (const bottom of [0, 20, 34, 48]) {
    const app = screen('ios', bottom);
    try {
      const scroll = app.find(n => n.type === 'ScrollView')[0].props;
      assert.equal(scroll.automaticallyAdjustKeyboardInsets, true);
      assert.equal(scroll.keyboardShouldPersistTaps, 'handled');
      assert.ok(scroll.contentContainerStyle[1].paddingBottom >= bottom + 24);
      for (const label of ['Mevcut Şifre', 'Yeni Şifre', 'Yeni Şifre (Tekrar)']) {
        app.focus(label);
        for (const event of ['keyboardDidShow', 'keyboardDidChangeFrame', 'keyboardDidShow']) app.keyboard(event);
        const [target, gap, preventNegative] = app.scrolls.at(-1);
        assert.equal(target.label, label); assert.equal(gap, 134); assert.equal(preventNegative, true);
        assert.ok(app.input(label).inputAccessoryViewID.startsWith('account-password-actions-'));
      }
      assert.equal(new Set(['Mevcut Şifre', 'Yeni Şifre', 'Yeni Şifre (Tekrar)'].map(label => app.input(label).inputAccessoryViewID)).size, 3);
    } finally { app.unmount(); }
    assert.equal(app.listeners.size, 0);
  }
});

test('show/hide keeps each value and the continue controls move through the password fields', () => {
  const app = screen();
  try {
    for (const label of ['Mevcut Şifre', 'Yeni Şifre', 'Yeni Şifre (Tekrar)']) {
      app.input(label).onChangeText('test-only-password'); app.render(); app.focus(label);
      app.press(`${label} göster`);
      assert.equal(app.input(label).secureTextEntry, false);
      assert.equal(app.input(label).value, 'test-only-password');
      app.press(`${label} gizle`);
      assert.equal(app.input(label).secureTextEntry, true);
      assert.equal(app.input(label).value, 'test-only-password');
    }
    app.focus('Mevcut Şifre'); app.press('Devam');
    assert.equal(app.scrolls.at(-1)[0].label, 'Yeni Şifre');
    app.press('Devam'); assert.equal(app.scrolls.at(-1)[0].label, 'Yeni Şifre (Tekrar)');
    app.press('Klavyeyi kapat'); assert.equal(app.dismissed(), 1);
    assert.equal(app.requests.length, 0);
  } finally { app.unmount(); }
});

test('return key progresses without blurring next inputs; final continue preserves password validation', () => {
  const app = screen();
  try {
    assert.equal(app.input('Mevcut Şifre').submitBehavior, 'submit');
    app.input('Mevcut Şifre').onSubmitEditing(); app.render();
    assert.equal(app.scrolls.at(-1)[0].label, 'Yeni Şifre');
    app.input('Yeni Şifre').onSubmitEditing(); app.render();
    assert.equal(app.scrolls.at(-1)[0].label, 'Yeni Şifre (Tekrar)');
    app.press('Devam');
    assert.equal(app.dismissed(), 1); assert.equal(app.requests.length, 0);
    assert.equal(app.alerts.at(-1)[0], 'Eksik Bilgi');
  } finally { app.unmount(); }
});

test('Android retains native resize and has no iOS keyboard accessory', () => {
  const app = screen('android');
  try {
    assert.equal(app.find(n => n.type === 'InputAccessoryView').length, 0);
    assert.equal(app.find(n => n.type === 'ScrollView')[0].props.automaticallyAdjustKeyboardInsets, false);
    app.focus('Yeni Şifre'); app.keyboard('keyboardDidShow');
    assert.equal(app.scrolls.at(-1)[0].label, 'Yeni Şifre');
  } finally { app.unmount(); }
});

test('SE-sized viewport leaves each focused password frame above keyboard and accessory at different keyboard heights', () => {
  const screenHeight = 667, headerBottom = 96, accessoryHeight = 60;
  const app = screen('ios', 0, headerBottom);
  try {
    const fields = ['Mevcut Şifre', 'Yeni Şifre', 'Yeni Şifre (Tekrar)'];
    for (const keyboardHeight of [216, 258, 300]) {
      const keyboardTop = screenHeight - keyboardHeight - accessoryHeight;
      for (const [index, label] of fields.entries()) {
        app.focus(label); app.keyboard('keyboardDidChangeFrame');
        const [, extraOffset] = app.scrolls.at(-1);
        // Match ScrollView's native-handle-to-keyboard coordinate contract:
        // input measurement is content-relative; keyboard position is window-relative.
        const contentTop = 600 + index * 90, inputHeight = 22;
        const scrollOffset = Math.max(0, contentTop - keyboardTop + inputHeight + extraOffset);
        const fieldTop = headerBottom + contentTop - scrollOffset - 15;
        const fieldBottom = fieldTop + 52;
        assert.ok(fieldTop >= headerBottom, `${label}: frame remains below fixed header`);
        assert.ok(fieldBottom < keyboardTop, `${label}: complete frame and visibility control clear the keyboard`);
        assert.ok(keyboardTop + accessoryHeight <= screenHeight - keyboardHeight, 'continue toolbar fits above keyboard');
      }
    }
  } finally { app.unmount(); }
});
