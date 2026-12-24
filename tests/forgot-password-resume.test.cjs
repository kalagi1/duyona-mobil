const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const KEY = '@duyona_pending_password_reset';
const EMAIL = 'deniz@example.invalid';
const flush = () => new Promise(resolve => setImmediate(resolve));

function compile(file, mocks) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: 'x.jsx', compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  vm.runInThisContext('(function(require,module,exports){' + code + '\n})', { filename: file })(name => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    if (name === 'react/jsx-runtime') return require(name);
    throw Error(name);
  }, module, module.exports);
  return module.exports;
}

// Her cagri uygulamanin sifirdan acilmasidir; yalnizca `store` telefonda kalir.
async function openApp(store, { params = {}, login = async () => ({}) } = {}) {
  const slots = [], setters = [], effects = [], requests = [], routes = [];
  let index = 0, tree;
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const hooks = { ...React,
    useState(initial) { const i = index++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; setters[i] ||= value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }; return [slots[i], setters[i]]; },
    useRef(initial) { return hooks.useState(() => ({ current: initial }))[0]; },
    useEffect(fn, deps) { const i = index++; if (!slots[i] || !same(slots[i].deps, deps)) { const old = slots[i]; slots[i] = { deps }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); }); } },
  };
  const native = Object.fromEntries(['KeyboardAvoidingView', 'ScrollView', 'Text', 'TextInput', 'TouchableOpacity', 'TouchableWithoutFeedback', 'View'].map(type => [type, type]));
  const component = name => ({ __esModule: true, default: name });
  const reset = compile('app/src/services/pendingPasswordReset.js', { '@react-native-async-storage/async-storage': component({
    getItem: async key => store.get(key) ?? null,
    setItem: async (key, value) => { store.set(key, value); },
    removeItem: async key => { store.delete(key); },
  }) });
  const Login = compile('app/login/index.jsx', {
    react: hooks,
    'react-native': { ...native, Keyboard: { dismiss() {} }, Platform: { OS: 'android' }, StyleSheet: { create: value => value } },
    'react-native-safe-area-context': { SafeAreaView: 'Safe', useSafeAreaInsets: () => ({ top: 36, bottom: 16 }) },
    'expo-router': { router: { replace: value => routes.push(value), canGoBack: () => false }, useLocalSearchParams: () => params },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    '../src/theme/formInput': { formContainerStyle: style => style },
    '../components/AgreementModal': component('AgreementModal'),
    '../components/AppAlert': component('AppAlert'),
    '../components/AppHeader': { AppBackButton: 'AppBackButton' },
    '../components/AppModal': component('Modal'),
    '../components/auth/AuthBrandIntro': component('AuthBrandIntro'),
    '../components/auth/AuthOtpModal': component('AuthOtpModal'),
    '../components/auth/GoogleLogo': component('GoogleLogo'),
    '../src/lib/feedback/store': { Alert: { alert() {} } },
    '../src/lib/legalContent': { getLoginLegalContent: () => '' },
    '../src/lib/shareLinks': { carrySharedContent: value => value, sharedContentAfterLogin: () => null },
    '../src/services/appleAuth': { loginWithApple: async () => false },
    '../src/services/googleAuth': { loginWithGoogle: async () => false },
    '../src/services/pendingPasswordReset': reset,
    '../src/services/siteContentService': { fetchPublicAuthBranding: async () => ({}) },
    '../src/services/authService': {
      login,
      requestForgotPasswordCode: async email => { requests.push(['request', email]); return { email_masked: 'de***@example.invalid' }; },
      verifyForgotPasswordCode: async (email, code) => { requests.push(['verify', email, code]); },
      resetForgotPassword: async email => { requests.push(['reset', email]); },
    },
  }).default;
  function expand(node) {
    if (!node || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') return expand(node.type(node.props));
    return { ...node, children: expand(node.props.children) };
  }
  const visit = (node, match) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => visit(n, match)) : [...(match(node) ? [node] : []), ...visit(node.children, match)];
  const text = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node?.children ? text(node.children) : '';
  const app = {
    requests, routes,
    async settle() { for (let i = 0; i < 4; i++) { index = 0; tree = expand(Login()); effects.splice(0).forEach(fn => fn()); await flush(); } },
    otp: () => visit(tree, n => n.type === 'AuthOtpModal')[0].props,
    modal: title => visit(tree, n => n.type === 'Modal').find(n => text(n).includes(title)).props,
    async press(label) { const node = visit(tree, n => n.type === 'TouchableOpacity' && text(n) === label)[0]; assert.ok(node, label); await node.props.onPress(); await app.settle(); },
    async type(placeholder, value) { visit(tree, n => n.type === 'TextInput' && n.props.placeholder === placeholder)[0].props.onChangeText(value); await app.settle(); },
    async askCode() { await app.press('Şifremi Unuttum'); await app.type('ornek@duyona.com', EMAIL); await app.press('E-posta Kodu Gönder'); },
  };
  await app.settle();
  return app;
}

test('the code step comes back after the app was closed while reading the e-mail', async () => {
  const store = new Map();
  const first = await openApp(store);
  assert.equal(first.otp().visible, false);
  await first.askCode();
  assert.equal(first.otp().visible, true);

  const second = await openApp(store);
  assert.equal(second.otp().visible, true);
  assert.match(second.otp().subtitle, /^de\*\*\*@example\.invalid/);
  assert.deepEqual(second.requests, [], 'no second e-mail is sent');
  second.otp().setCode('123456'); await second.settle();
  await second.otp().onConfirm(); await second.settle();
  assert.deepEqual(second.requests, [['verify', EMAIL, '123456']]);
  assert.equal(second.otp().visible, false);
  assert.equal(second.modal('Yeni Şifre Oluştur').visible, true);
  assert.doesNotMatch(store.get(KEY), /123456/);

  const third = await openApp(store);
  assert.equal(third.otp().visible, false);
  assert.equal(third.modal('Yeni Şifre Oluştur').visible, true);
  await third.type('Yeni şifre', 'test-only-password');
  await third.type('Şifre tekrar', 'test-only-password');
  assert.doesNotMatch(store.get(KEY), /test-only-password/);
  await third.press('Şifreyi Sıfırla');
  assert.deepEqual(third.requests, [['reset', EMAIL]]);
  assert.equal(store.has(KEY), false);
});

test('the phone back button keeps the code usable, the close button ends the flow', async () => {
  const store = new Map();
  const app = await openApp(store);
  await app.askCode();
  app.otp().onBack(); await app.settle();
  assert.equal(app.otp().visible, false);
  await app.press('Şifremi Unuttum');
  assert.equal(app.otp().visible, true);
  assert.equal(app.requests.length, 1);

  app.otp().onClose(); await app.settle();
  assert.equal(store.has(KEY), false);
  await app.press('Şifremi Unuttum');
  assert.equal(app.otp().visible, false);
  assert.equal(app.modal('Şifre sıfırlama kodunu').visible, true);
});

test('expired or damaged records, a successful login and adding an account never reopen the code step', async () => {
  const record = (step, minutes) => JSON.stringify({ email: EMAIL, step, savedAt: Date.now() - minutes * 60000 });
  for (const [value, visible] of [[record('code', 9), true], [record('code', 11), false], [record('other', 1), false], [record('code', -5), false], ['{broken', false], ['null', false]]) {
    const store = new Map([[KEY, value]]);
    assert.equal((await openApp(store)).otp().visible, visible, value);
    assert.equal(store.has(KEY), visible);
  }
  const store = new Map([[KEY, record('code', 1)]]);
  assert.equal((await openApp(store, { params: { add_account: '1' } })).otp().visible, false);
  const app = await openApp(store);
  app.otp().onBack(); await app.settle();
  await app.type('E-posta adresin veya kullanıcı adın', 'deniz');
  await app.type('••••••', 'test-only-password');
  await app.press('Giriş Yap');
  assert.deepEqual(app.routes, ['/']);
  assert.equal(store.has(KEY), false);
});
