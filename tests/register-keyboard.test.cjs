const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const file = 'app/register/index.jsx';
const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  fileName: file,
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});

function setup(platform) {
  const slots = [], effects = [], frames = new Map(), listeners = new Map(), scrolls = [];
  const positions = { 'Ad Soyad': 140, 'Kullanıcı Adı': 240, 'E-posta': 340, 'Şifre': 440, 'Tekrar': 540, 'Vergi Numarası': 740 };
  const content = {};
  let cursor = 0, nextFrame = 0, viewportHeight = 600, tree;
  const native = Object.fromEntries([
    'View', 'Text', 'TextInput', 'ScrollView', 'KeyboardAvoidingView', 'TouchableOpacity', 'TouchableWithoutFeedback',
  ].map(type => [type, type]));
  Object.assign(native, {
    Platform: { OS: platform },
    StyleSheet: { create: styles => styles },
    Keyboard: {
      dismiss() {},
      metrics: () => undefined,
      addListener(name, fn) {
        listeners.set(name, fn);
        return { remove: () => listeners.delete(name) };
      },
    },
  });
  const hooks = {
    ...React,
    useState(initial) {
      const key = cursor++;
      if (!(key in slots)) slots[key] = typeof initial === 'function' ? initial() : initial;
      return [slots[key], value => { slots[key] = typeof value === 'function' ? value(slots[key]) : value; }];
    },
    useRef: value => hooks.useState(() => ({ current: value }))[0],
    useCallback: fn => fn,
    useMemo: fn => fn(),
    useEffect: fn => effects.push(fn),
  };
  const mocks = {
    react: hooks, 'react-native': native,
    'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView', useSafeAreaInsets: () => ({ bottom: 20 }) },
    'expo-router': { router: {}, useLocalSearchParams: () => ({}) },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'expo-document-picker': {},
    '@expo/vector-icons': { Ionicons: 'Icon' },
    '../components/auth/AuthBrandIntro': 'AuthBrandIntro',
    '../components/AgreementModal': 'AgreementModal',
    '../src/theme/formInput': { formContainerStyle: style => style },
    '../src/lib/shareLinks': {},
    '../src/lib/adTracking': {},
    '../src/lib/apiClient': {},
    '../src/lib/mediaUpload': {},
    '../src/services/agreementService': {},
    '../src/services/siteContentService': { fetchPublicAuthBranding: async () => ({}) },
  };
  const module = { exports: {} };
  vm.runInNewContext('(function(require,module,exports){' + outputText + '\n})', {
    requestAnimationFrame: fn => { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
  })(name => Object.hasOwn(mocks, name) ? mocks[name] : require(name), module, module.exports);

  const scrollHandle = {
    getNativeScrollRef: () => ({ measureInWindow: fn => fn(0, 60, 390, viewportHeight) }),
    getInnerViewRef: () => content,
    scrollTo: ({ y }) => scrolls.push(y),
  };
  const fields = new Map();
  function find(node, predicate) {
    if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean);
    if (!node || typeof node !== 'object') return undefined;
    return predicate(node) ? node : find(node.children ?? node.props.children, predicate);
  }
  function expand(node) {
    if (Array.isArray(node)) return node.map(expand);
    if (!React.isValidElement(node)) return node;
    if (typeof node.type === 'function') return expand(node.type(node.props));
    if (node.type === 'ScrollView') node.props.ref.current = scrollHandle;
    if (node.type === 'View' && node.props.collapsable === false) {
      const input = find(node, candidate => candidate.type === 'TextInput');
      const label = input.props.accessibilityLabel;
      if (!fields.has(label)) fields.set(label, {
        measureLayout(ancestor, callback) {
          assert.equal(ancestor, content);
          callback(0, positions[label], 300, 76);
        },
      });
      node.props.ref.current = fields.get(label);
    }
    return { ...node, children: expand(node.props.children) };
  }
  function render() {
    cursor = 0;
    effects.length = 0;
    tree = expand(module.exports.default());
  }
  render();
  const cleanups = effects.map(fn => fn());
  const scroll = () => find(tree, node => node.type === 'ScrollView').props;
  return {
    scroll, scrolls, listeners, render,
    usernameError: () => find(tree, node => node.type === 'Text' && node.props.accessibilityLiveRegion === 'polite')?.children,
    field: label => find(tree, node => node.type === 'TextInput' && node.props.accessibilityLabel === label).props,
    keyboard: (event, screenY) => listeners.get(event)?.({ endCoordinates: { screenY } }),
    resize: height => { viewportHeight = height; scroll().onLayout(); },
    offset: y => scroll().onScroll({ nativeEvent: { contentOffset: { y } } }),
    flush: () => {
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach(fn => fn());
    },
    psychologist: () => {
      find(tree, node => node.type === 'TouchableOpacity' && node.children?.children === 'Psikolog').props.onPress();
      render();
    },
    unmount: () => cleanups.forEach(fn => fn?.()),
  };
}

test('the registration field flags Turkish letters, spaces, dashes and other symbols', () => {
  const app = setup('android');
  const username = () => app.field('Kullanıcı Adı');
  assert.equal(username().autoCorrect, false);

  for (const value of ['Çağrı', 'ı', 'ö', 'ş', 'ü', 'İ', 'deniz ali', 'deniz-ali', 'deniz/ali', 'deniz\n', '🌿', ' deniz']) {
    username().onChangeText(value);
    app.render();
    assert.equal(username().value, value);
    assert.match(app.usernameError(), /alt çizgi/);
  }

  username().onChangeText('Deniz_23.k');
  app.render();
  assert.equal(app.usernameError(), undefined);
  app.unmount();
});

test('iOS reveals the entire password field using the keyboard frame and follows later height changes', () => {
  const app = setup('ios');
  assert.equal(app.scroll().automaticallyAdjustKeyboardInsets, true);
  app.field('Şifre').onFocus();
  app.flush();
  assert.deepEqual(app.scrolls, []);

  app.keyboard('keyboardDidShow', 390);
  app.flush();
  assert.deepEqual(app.scrolls, [202]);
  app.offset(202);
  app.keyboard('keyboardDidChangeFrame', 350);
  app.flush();
  assert.deepEqual(app.scrolls, [202, 242]);

  app.offset(242);
  app.field('E-posta').onFocus();
  app.field('Şifre').onBlur();
  app.flush();
  assert.deepEqual(app.scrolls, [202, 242]);
});

test('Android tracks the last focused field through viewport resize, including the optional tax number', () => {
  const app = setup('android');
  assert.equal(app.scroll().automaticallyAdjustKeyboardInsets, false);
  app.psychologist();
  app.field('Şifre').onFocus();
  app.field('Vergi Numarası').onFocus();
  app.resize(310);
  app.flush();
  assert.deepEqual(app.scrolls, [522]);

  app.offset(522);
  app.field('Ad Soyad').onFocus();
  app.flush();
  assert.deepEqual(app.scrolls, [522, 132]);
  app.field('Kullanıcı Adı').onFocus();
  app.field('Kullanıcı Adı').onBlur();
  app.flush();
  assert.deepEqual(app.scrolls, [522, 132]);
  app.unmount();
  assert.equal(app.listeners.size, 0);
});
