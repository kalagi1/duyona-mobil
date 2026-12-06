const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./feed-render.cjs');

function createSudokuRenderer(options = {}) {
  let cursor = 0, refCursor = 0, effectCursor = 0, memoCursor = 0;
  const refs = [], effects = [], pendingEffects = [], memos = [];
  const memo = (fn, deps) => {
    const key = memoCursor++;
    if (!memos[key] || !deps || deps.some((value, i) => !Object.is(value, memos[key].deps[i]))) memos[key] = { deps, value: fn() };
    return memos[key].value;
  };
  const storage = options.storage || new Map();
  const requests = [], navigations = [];
  const appStateListeners = new Set();
  let removalGuard;
  const registerEffect = (fn, deps) => {
    const key = effectCursor++;
    const previous = effects[key];
    if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
      const effect = { deps, cleanup: previous?.cleanup };
      effects[key] = effect;
      pendingEffects.push(() => { effect.cleanup?.(); effect.cleanup = fn(); });
    }
  };
  const navigation = { dispatch: action => navigations.push(action) };
  const states = [];
  const grid = Array.from({ length: 9 }, () => Array(9).fill(0));
  if (options.screen !== 'levels') {
    states[2] = options.grid || grid;
    states[3] = options.solution || grid.map(row => row.map((_, i) => i + 1));
    states[4] = options.fixed || grid.map(row => row.map(() => false));
    states[10] = Boolean(options.loading);
  }
  const r = createRenderer(390, 'Açık', {
    react: { ...React,
      useState: initial => {
        const key = cursor++;
        if (!(key in states)) states[key] = typeof initial === 'function' ? initial() : initial;
        return [states[key], value => { states[key] = typeof value === 'function' ? value(states[key]) : value; }];
      },
      useMemo: memo, useCallback: (fn, deps) => memo(() => fn, deps),
      useEffect: registerEffect,
      useRef: value => { const key = refCursor++; return refs[key] ||= { current: value }; },
    },
    'expo-router': { router: { back: () => navigations.push({ type: 'BACK' }), canGoBack: () => true, replace: path => navigations.push({ type: 'REPLACE', path }), push: destination => navigations.push(destination) }, useNavigation: () => navigation, useLocalSearchParams: () => ({ difficulty: 'easy', level: 1 }) },
    'expo-router/react-navigation': { usePreventRemove: (enabled, callback) => { removalGuard = enabled ? callback : null; } },
    '../src/lib/safeNavigation': { useFocusEffect: callback => registerEffect(callback, [callback]) },
    'react-native': { ...require('react-native-web'), AppState: { currentState: 'active', addEventListener: (_, listener) => { appStateListeners.add(listener); return { remove: () => appStateListeners.delete(listener) }; } } },
    '@react-native-async-storage/async-storage': { getItem: async key => storage.get(key) || null, setItem: async (key, value) => { storage.set(key, value); }, removeItem: async key => { storage.delete(key); }, getAllKeys: async () => [...storage.keys()], multiGet: async keys => keys.map(key => [key, storage.get(key) || null]) },
    'expo-status-bar': { StatusBar: () => null },
    'react-native-safe-area-context': { SafeAreaView: p => React.createElement(r.RN.View, { style: p.style }, p.children), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) },
    '../components/AppModal': { __esModule: true, default: () => null },
    '../src/lib/apiClient': { __esModule: true, default: { get: async () => ({ data: [] }), post: async (url, body) => { requests.push({ url, body }); return { data: { progress_id: 7, puzzle: grid, solution: states[3], lives: 3 } }; } } },
  });
  const Screen = r.load(options.screen === 'levels' ? 'app/sudoku/index.jsx' : 'app/sudoku/play.jsx').default;
  let tree;
  const render = () => { cursor = 0; refCursor = 0; effectCursor = 0; memoCursor = 0; tree = Screen(); return tree; };
  // Hafızalı (React.memo) bileşenler kanca kullanmaz; ağacı gezerken içlerini de aç.
  const expandMemo = node => node.type?.$$typeof === Symbol.for('react.memo') && typeof node.type.type === 'function' ? node.type.type(node.props) : null;
  const find = (predicate, node = tree) => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(n => find(predicate, n)) : [...(predicate(node) ? [node] : []), ...(expandMemo(node) ? find(predicate, expandMemo(node)) : []), ...(node.props?.children !== undefined ? find(predicate, node.props.children) : [])];
  render();
  return {
    ...r, render, find, storage, requests, navigations,
    requestRemoval(action = { type: 'GO_BACK', source: 'play' }) { removalGuard?.({ data: { action } }); render(); },
    changeAppState(value) { appStateListeners.forEach(fn => fn(value)); render(); },
    async flushEffects() {
      for (let i = 0; i < 4; i++) {
        pendingEffects.splice(0).forEach(fn => fn());
        await new Promise(resolve => setImmediate(resolve));
        render();
      }
    },
    cleanup() { effects.forEach(effect => effect.cleanup?.()); },
    measure(id, width, height) { find(n => n.props?.testID === id)[0].props.onLayout({ nativeEvent: { layout: { width, height } } }); render(); },
    html() { return renderToStaticMarkup(tree); },
  };
}
module.exports = { createSudokuRenderer };
