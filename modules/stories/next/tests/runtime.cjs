/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function createLoader(overrides = {}, { development = true, flag } = {}) {
  const cache = new Map();
  const load = file => {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    });
    const req = name => {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name.startsWith('.')) {
        const base = path.resolve(path.dirname(file), name);
        const target = ['', '.ts', '.tsx', '.js', '.jsx'].map(ext => base + ext).find(p => fs.existsSync(p) && fs.statSync(p).isFile());
        if (!target) throw Error(`Missing import ${name} in ${file}`);
        return load(target);
      }
      return require(name);
    };
    vm.runInThisContext(`(function(require,module,exports,__DEV__,process){${outputText}\n})`, { filename: file })(req, module, module.exports, development, { env: { EXPO_PUBLIC_STORIES_NEXT_ENABLED: flag } });
    return module.exports;
  };
  return load;
}
const root = path.resolve(__dirname, '..');
const loadNext = (file, overrides, env) => createLoader(overrides, env)(path.join(root, file));
const media = (kind = 'image') => ({ id: 'media-1', uri: 'file:///source.jpg', kind, source: 'gallery', width: 4000, height: 3000, durationMs: kind === 'video' ? 12000 : 0, muted: false, fit: 'cover', trim: { start: 0, end: 1 }, transform: { x: .5, y: .5, scale: 1, rotation: 0 } });
const document = (id = 'doc-1', kind = 'image') => loadNext('core/document.ts').createStoryDocument(id, media(kind));
const success = doc => ({ documentId: doc.id, revision: doc.revision, status: 'success', artifact: { uri: 'file:///output.jpg', mime: doc.media.kind === 'video' ? 'video/mp4' : 'image/jpeg', width: 1080, height: 1920, bytes: 1234, ...(doc.media.kind === 'video' ? { coverUri: 'file:///cover.jpg', durationMs: 12000 } : {}) } });

function createShell({ width = 390, height = 844, insets = { top: 47, bottom: 34, left: 0, right: 0 }, source = 'camera', canGoBack = true, screenFile = 'app/StoryComposerScreen.tsx', props = {}, overrides = {} } = {}) {
  const slots = [], effects = [], foreground = new Set(), backs = new Set();
  let index = 0, dirty = false, tree, alive = true;
  let pathname = '/story/next';
  const calls = { back: 0, replace: [] };
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  const hooks = { ...React,
    useState(initial) { const i = index++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], value => { const next = typeof value === 'function' ? value(slots[i]) : value; if (!Object.is(next, slots[i])) { slots[i] = next; dirty = true; } }]; },
    useMemo(fn) { return fn(); }, useCallback(fn) { return fn; },
    useRef(initial) { const i = index++; return slots[i] ||= { current: initial }; },
    useEffect(fn, deps) { const i = index++, old = slots[i]; if (!old || !same(old.deps, deps)) { slots[i] = { deps, cleanup: old?.cleanup }; effects.push(() => { old?.cleanup?.(); slots[i].cleanup = fn(); }); } },
    useSyncExternalStore(subscribe, snapshot) { hooks.useEffect(() => subscribe(() => { dirty = true; }), [subscribe]); return snapshot(); },
  };
  const native = {
    View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: props => props.visible ? React.createElement('Modal', props, props.children) : null,
    StyleSheet: { create: x => x, absoluteFill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } }, useWindowDimensions: () => ({ width, height }),
    ActivityIndicator: 'ActivityIndicator', Linking: { openSettings: async () => {} },
    Animated: { View: 'AnimatedView', Value: class { setValue() {} }, timing: () => ({ start() {}, stop() {} }) },
    BackHandler: { addEventListener: (_, cb) => { backs.add(cb); return { remove: () => backs.delete(cb) }; } },
    AppState: { currentState: 'active', addEventListener: (_, cb) => { foreground.add(cb); return { remove: () => foreground.delete(cb) }; } },
  };
  const load = createLoader({
    react: hooks, 'react-native': native, 'expo-router': { Stack: { Screen: 'StackScreen' }, usePathname: () => pathname, router: { canGoBack: () => canGoBack, back: () => calls.back++, replace: value => calls.replace.push(value) } },
    'expo-status-bar': { StatusBar: 'StatusBar' }, '@expo/vector-icons': { Ionicons: 'Icon' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    '../media/nativeCapture': { createNativeCaptureRuntime: () => ({ retain: () => () => {}, store: { remove: async () => {} } }) },
    '../camera/CameraScreen': { __esModule: true, default: props => React.createElement('CameraBoundary', props, React.createElement('Pressable', { accessibilityLabel: 'Galeriyi aç', onPress: props.onGallery }), React.createElement('Pressable', { accessibilityLabel: 'Hikâyeyi kapat', onPress: props.onClose })) },
    '../camera/CapturePreview': { __esModule: true, default: props => React.createElement('PreviewBoundary', props) },
    ...overrides,
  });
  const Screen = load(path.join(root, screenFile)).default;
  const expand = el => {
    if (!el || typeof el !== 'object') return el;
    if (Array.isArray(el)) return el.map(expand);
    if (typeof el.type === 'function') return expand(el.type(el.props));
    return { type: el.type, props: el.props, children: expand(el.props?.children) };
  };
  const render = () => { if (!alive) return; dirty = false; index = 0; tree = expand(React.createElement(Screen, { source, ...props })); effects.splice(0).forEach(fn => fn()); };
  const settle = () => { for (let n = 0; dirty && n < 10; n++) render(); };
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => n == null ? [] : find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(node.children ? find(predicate, node.children) : [])];
  render(); settle();
  return { calls, find, render, settle, async flush() { for (let n=0;n<8;n++) { await new Promise(r => setImmediate(r)); settle(); } }, navigate(path) { pathname = path; render(); settle(); }, press(label) { const button = find(n => n.type === 'Pressable' && n.props.accessibilityLabel === label)[0]; if (!button) throw Error(label); if (!button.props.disabled) button.props.onPress?.(); settle(); }, back() { const consumed = [...backs].some(cb => cb()); settle(); return consumed; }, foreground(active) { foreground.forEach(cb => cb(active ? 'active' : 'background')); settle(); }, unmount() { alive = false; slots.forEach(slot => slot?.cleanup?.()); } };
}
module.exports = { createLoader, loadNext, root, media, document, success, createShell };
