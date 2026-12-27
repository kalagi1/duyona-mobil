const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const RN = require('react-native-web');
const { renderToStaticMarkup } = require('react-dom/server');
const transform = file => babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false, plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] }).code;
function load(code, mocks, schedule = setTimeout, cancel = clearTimeout) {
 const mod = { exports: {} };
 vm.runInThisContext('(function(require,module,exports,setTimeout,clearTimeout){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports, schedule, cancel);
 return mod.exports;
}
const helper = load(transform('app/src/lib/hashtagSearch.js'), {});
const code = transform('app/discover/search.jsx');
function harness({ params = {}, get = async () => ({ data: { items: [] } }) } = {}) {
 let cursor = 0, input;
 const states = [], refs = [], effects = [], timers = new Map(), actions = [], pushes = [], requests = [];
 let timerId = 0;
 const mockReact = {
  ...React,
  useState(initial) { const i = cursor++; if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
  useRef(initial) { const i = cursor++; return refs[i] ||= { current: initial }; },
  useMemo(fn) { cursor++; return fn(); },
  useEffect(fn, deps) { const i = cursor++; const old = effects[i]; if (!old || deps.some((value, j) => value !== old.deps[j])) { old?.cleanup?.(); effects[i] = { deps, fn, pending: true }; } },
 };
 const mocks = {
  react: mockReact,
  'react-native': { ...RN, Keyboard: { dismiss() {} }, TouchableOpacity: props => { actions.push(props); return React.createElement(RN.View, null, props.children); } },
  '@expo/vector-icons': { Ionicons: () => null, MaterialIcons: () => null },
  '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async () => {} },
  'expo-router': { useLocalSearchParams: () => params, router: { push: value => pushes.push(value), setParams: value => Object.assign(params, value) } },
  'react-native-safe-area-context': { SafeAreaView: RN.View },
  '../components/SnakeLoader': { __esModule: true, default: 'ActivityIndicator' }, '../components/AppHeader': { AppBackButton: () => null },
  '../components/FeedPostCard': { __esModule: true, default: ({ post }) => React.createElement(RN.Text, null, post.caption) },
  '../components/SearchInput': { __esModule: true, default: props => { input = props; return null; } },
  '../src/theme/emptyState': { EMPTY_TITLE: {}, EMPTY_DESCRIPTION: {} },
  '../src/config/api': { API_CONFIG: {} },
  '../src/lib/hashtagSearch': helper,
  '../src/lib/apiClient': { __esModule: true, default: { get: (...args) => { requests.push(args); return get(...args); } } },
 };
 const Screen = load(code, mocks, fn => { const id = ++timerId; timers.set(id, fn); return id; }, id => timers.delete(id)).default;
 function render() {
  cursor = 0; actions.length = 0;
  const html = renderToStaticMarkup(React.createElement(Screen));
  for (const effect of effects) if (effect?.pending) { effect.pending = false; effect.cleanup = effect.fn(); }
  return html;
 }
 async function flush() { const pending = [...timers.values()]; timers.clear(); await Promise.all(pending.map(fn => fn())); await Promise.resolve(); }
 return { render, flush, actions, pushes, requests, change(text) { input.onChangeText(text); }, input: () => input };
}
test('bare hash displays popular suggestions and pressing one opens its feed', async () => {
 const app = harness({ get: async () => ({ data: { items: [{ tag: 'kaygı', posts_count: 7 }] } }) });
 app.render(); app.change('#'); app.render(); await app.flush();
 const html = app.render();
 assert.ok(html.includes('Popüler etiketler'));
 assert.ok(html.includes('#kaygı'));
 assert.ok(!html.includes('Bu etiket için içerik yok'));
 await app.actions.find(action => action.accessibilityLabel === '#kaygı etiketini aç').onPress();
 assert.deepEqual(app.pushes, [{ pathname: '/discover/search', params: { hashtag: 'kaygı' } }]);
});
test('typing filters the catalog and no matches have a distinct empty state', async () => {
 const app = harness({ get: async (url, config) => ({ data: { items: config.params.q === 'kay' ? [{ tag: 'kaygı', posts_count: 7 }] : [] } }) });
 app.render(); app.change('#kay'); app.render(); await app.flush();
 assert.ok(app.render().includes('#kaygı'));
 app.change('#olmayan'); app.render(); await app.flush();
 const html = app.render();
 assert.ok(html.includes('Etiket bulunamadı'));
 assert.ok(!html.includes('#kaygı'));
 assert.ok(!html.includes('yüklenemedi'));
});
test('server failure shows retry and can recover to suggestions', async () => {
 let fail = true;
 const app = harness({ get: async () => { if (fail) throw new Error('500'); return { data: { items: [{ tag: 'umut', posts_count: 1 }] } }; } });
 app.render(); app.change('#'); app.render(); await app.flush();
 assert.ok(app.render().includes('Etiketler yüklenemedi'));
 fail = false;
 app.actions.find(action => action.accessibilityRole === 'button').onPress();
 app.render(); await app.flush();
 assert.ok(app.render().includes('#umut'));
});
test('a selected tag requests its posts and separates feed errors from empty feeds', async () => {
 const app = harness({ params: { hashtag: 'kaygı' }, get: async () => { throw new Error('500'); } });
 app.render(); await app.flush();
 assert.ok(app.render().includes('Gönderiler yüklenemedi'));
 assert.ok(!app.render().includes('Bu etiket için içerik yok'));
 assert.equal(app.requests.find(([url]) => url === '/posts')[1].params.hashtag, 'kaygı');
 const empty = harness({ params: { hashtag: 'olmayan' } });
 empty.render(); await empty.flush();
 assert.ok(empty.render().includes('Bu etiket için içerik yok'));
});
test('late suggestions never replace the results for the latest query', async () => {
 let completeOld;
 const app = harness({ get: async (url, config) => {
  if (config.params.q === 'kay') return new Promise(resolve => { completeOld = resolve; });
  return { data: { items: [{ tag: 'umut', posts_count: 1 }] } };
 } });
 app.render(); app.change('#kay'); app.render();
 const oldRequest = app.flush();
 app.change('#umu'); app.render(); await app.flush();
 assert.ok(app.render().includes('#umut'));
 completeOld({ data: { items: [{ tag: 'kaygı', posts_count: 7 }] } });
 await oldRequest;
 const html = app.render();
 assert.ok(html.includes('#umut'));
 assert.ok(!html.includes('#kaygı'));
});
