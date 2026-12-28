const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const load = (file, mocks) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const module = { exports: {} };
  vm.runInNewContext(`(function(require,module,exports){${outputText}\n})`, { FormData, requestAnimationFrame: () => 1, cancelAnimationFrame() {} })(
    (name) => (Object.hasOwn(mocks, name) ? mocks[name] : require(name)), module, module.exports);
  return module.exports;
};
const text = (node) => (Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.children) : typeof node === 'string' ? node : '');

function setup() {
  const slots = [], sent = [], previews = [];
  let cursor = 0, tree;
  const native = Object.fromEntries(['View', 'Text', 'TextInput', 'ScrollView', 'KeyboardAvoidingView', 'TouchableOpacity', 'TouchableWithoutFeedback'].map((type) => [type, type]));
  Object.assign(native, {
    Platform: { OS: 'android' }, StyleSheet: { create: (styles) => styles },
    Keyboard: { dismiss() {}, metrics: () => undefined, addListener: () => ({ remove() {} }) },
  });
  const hooks = {
    ...React,
    useState(initial) {
      const key = cursor++;
      if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
      return [slots[key], (value) => { slots[key] = typeof value === 'function' ? value(slots[key]) : value; }];
    },
    useRef: (value) => hooks.useState(() => ({ current: value }))[0],
    useCallback: (fn) => fn, useMemo: (fn) => fn(), useEffect() {},
  };
  const preview = (kind) => async (payload) => { previews.push([kind, payload.name]); return { content: `${kind} metni`, version: `${kind}-1` }; };
  const Screen = load('app/register/index.jsx', {
    react: hooks, 'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 0 }) },
    'expo-router': { router: { replace() {} }, useLocalSearchParams: () => ({}) },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-document-picker': { getDocumentAsync: async () => ({ assets: [{ uri: 'file:///belge.pdf', name: 'belge.pdf', mimeType: 'application/pdf' }] }) },
    '@expo/vector-icons': { Ionicons: 'Icon' },
    '../components/auth/AuthBrandIntro': 'AuthBrandIntro', '../components/AgreementModal': 'AgreementModal',
    '../src/theme/formInput': { formContainerStyle: (style) => style },
    '../src/lib/shareLinks': { carrySharedContent: () => ({}) }, '../src/lib/adTracking': { trackRegistration() {} },
    '../src/lib/apiClient': { default: { post: async () => ({}) }, __esModule: true },
    '../src/lib/mediaUpload': { fileToBase64DataUri: async () => 'data:', postWithMediaFallback: async ({ jsonFallback }) => sent.push(await jsonFallback()) },
    '../src/services/agreementService': { getPsychologistAgreementPreview: preview('psikolog') },
    '../src/services/siteContentService': {},
  }).default;
  const expand = (node) => {
    if (Array.isArray(node)) return node.map(expand);
    if (!React.isValidElement(node)) return node;
    return typeof node.type === 'function' ? expand(node.type(node.props)) : { ...node, children: expand(node.props.children) };
  };
  const all = (node, ok, out = []) => {
    if (Array.isArray(node)) node.forEach((child) => all(child, ok, out));
    else if (node && typeof node === 'object') { if (ok(node)) out.push(node); all(node.children, ok, out); }
    return out;
  };
  const render = () => { cursor = 0; tree = expand(Screen()); };
  const button = (label) => all(tree, (n) => n.type === 'TouchableOpacity' && text(n).includes(label))[0];
  const settle = async () => { await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r)); render(); };
  const modals = () => all(tree, (n) => n.type === 'AgreementModal').map((n) => n.props);
  render();
  return {
    sent, previews, button, modals,
    // Gercek dokunusta oldugu gibi bir olay nesnesi verilir
    press: async (label) => { button(label).props.onPress({ nativeEvent: {} }); await settle(); },
    modal: async (action) => { modals().find((m) => m.visible)[action](); await settle(); },
    fill: async () => {
      for (const [label, value] of [['Ad Soyad', 'Aday Bir'], ['Kullanıcı Adı', 'aday'], ['E-posta', 'a@example.test'], ['Şifre', 'deneme1'], ['Tekrar', 'deneme1']]) {
        all(tree, (n) => n.type === 'TextInput' && n.props.accessibilityLabel === label)[0].props.onChangeText(value); render();
      }
    },
  };
}

async function acceptTexts(app) {
  await app.press('Kullanım Koşulları'); await app.modal('onConfirm');
  await app.press('Gizlilik Politikası'); await app.modal('onConfirm');
}

test('a normal member still registers with one tap', async () => {
  const app = setup();
  await app.fill(); await acceptTexts(app); await app.press('Kayıt Ol');
  assert.equal(app.sent.length, 1);
  assert.deepEqual(app.previews, []);
});

test('a psychologist cannot register before seeing the agreement', async () => {
  const app = setup();
  await app.press('Psikolog'); await app.fill(); await acceptTexts(app);
  for (const label of ['Lisans / Diploma Belgesi', 'Sabıka']) await app.press(label);
  await app.press('Kayıt Ol');
  assert.deepEqual(app.sent, [], 'sözleşme görülmeden kayıt gönderilmemeli');
  assert.deepEqual(app.previews, [['psikolog', 'Aday Bir']]);
  assert.equal(app.modals().find((m) => m.visible).content, 'psikolog metni');
  await app.modal('onConfirm');
  assert.equal(app.sent.length, 1);
  assert.equal(app.sent[0].psychologist_agreement_version, 'psikolog-1');
});
