const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const babel = require('@babel/core');
const React = require('react');
const ts = require('typescript');
function load(file, mocks) {
 const mod = { exports: {} };
 const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), { filename: file, babelrc: false, configFile: false,
  plugins: [['@babel/plugin-transform-react-jsx', { runtime: 'automatic' }], '@babel/plugin-transform-modules-commonjs'] });
 vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(name => name in mocks ? mocks[name] : require(name), mod, mod.exports);
 return mod.exports;
}
const privacy = load('app/src/lib/profilePrivacy.js', {});
function screen({ initial = false, response, storageFails = false, apiFails = false } = {}) {
 let profile = initial === undefined ? undefined : { id: 5, name: 'Deniz', is_private_account: initial };
 let index = 0, refIndex = 0, release;
 const states = [], refs = [], writes = [], alerts = [], saved = [];
 let waiting = false;
 const Screen = load('app/profile/privacy.jsx', {
  '../src/theme/settings': require('./helpers/feed-render.cjs').createRenderer().load('app/src/theme/settings.js'),
    '../src/lib/settingsNavigation': require('./helpers/feed-render.cjs').createRenderer().load('app/src/lib/settingsNavigation.js'),
  react: { ...React, useEffect() {},
   useState: value => { const i = index++; if (!(i in states)) states[i] = value; return [states[i], next => { states[i] = typeof next === 'function' ? next(states[i]) : next; }]; },
   useRef: value => { const i = refIndex++; return refs[i] || (refs[i] = { current: value }); },
  },
  'react-native': { ScrollView: 'Scroll', StyleSheet: { create: x => x }, Switch: 'Switch', Text: 'Text', TouchableOpacity: 'Button', View: 'View' },
  'react-native-safe-area-context': { SafeAreaView: 'Safe' },
  '@expo/vector-icons': { MaterialIcons: 'Icon' }, 'expo-router': { router: {} },
  '@tanstack/react-query': {
   useQuery: () => ({ data: undefined }),
   useMutation: () => ({ isPending: false, mutate: () => {} }),
  },
  '@react-native-async-storage/async-storage': { getItem: async () => '{"name":"Deniz"}', setItem: async (key, data) => { if (storageFails) throw Error('disk'); saved.push(JSON.parse(data)); } },
  '../src/lib/feedback/store': { Alert: { alert: (...args) => alerts.push(args) } },
  '../components/AppHeader': { __esModule: true, default: 'Header' },
  '../components/ConsentSettings': { __esModule: true, default: 'ConsentSettings' },
  '../src/hooks/useAppQueries': { useProfileQuery: () => ({ data: profile }) },
  '../src/lib/queryClient': { queryClient: { cancelQueries: async () => {}, setQueryData: (key, value) => { profile = typeof value === 'function' ? value(profile) : value; }, invalidateQueries: async () => {} } },
  '../src/lib/apiClient': { __esModule: true, default: { put: async (url, data) => {
   writes.push({ url, data }); if (waiting) await new Promise(resolve => { release = resolve; });
   if (apiFails) throw Error('network');
   return { data: response === undefined ? { id: 5, is_private_account: data.is_private_account } : response };
  } } },
  '../src/services/queryOptions': { queryKeys: { profile: () => ['profile'] } },
  '../../modules/stories/viewer/safety': { getStoryControls: async () => ({}), setStoryControls: async () => ({}) },
  './_settingsShared': { PRIMARY: '#A34A38', SectionCard: 'Section' }, '../src/lib/profilePrivacy': privacy,
 }).default;
 function render() {
  index = 0; refIndex = 0;
  function find(node) {
   if (Array.isArray(node)) return node.map(find).find(Boolean);
   if (!React.isValidElement(node)) return null;
   return node.type === 'Switch' && node.props.accessibilityLabel === 'Gizli Hesap' ? node : find(node.props.children);
  }
  return find(Screen()).props;
 }
 return { render, writes, alerts, saved, profile: () => profile, delay: () => { waiting = true; }, release: () => release() };
}
test('privacy UI changes only after server confirmation, merges cache and persists reopening state', async () => {
 const s = screen();
 assert.equal(s.render().value, false);
 s.delay(); const saving = s.render().onValueChange(true);
 await Promise.resolve();
 assert.equal(s.render().value, false);
 assert.equal(s.render().disabled, true);
 await s.render().onValueChange(true);
 assert.equal(s.writes.length, 1);
 s.release(); await saving;
 assert.equal(s.render().value, true);
 assert.equal(s.profile().name, 'Deniz');
 assert.equal(s.saved[0].is_private_account, true);
 assert.equal(screen({ initial: s.profile().is_private_account }).render().value, true);
 assert.deepEqual(s.writes[0], { url: '/profile', data: { is_private_account: true } });
});
test('reopening an account shows the confirmed public state', async () => {
 const s = screen({ initial: true });
 await s.render().onValueChange(false);
 assert.equal(s.render().value, false);
 assert.equal(s.saved[0].is_private_account, false);
});
test('failed, missing or contradictory server acknowledgements never claim privacy is enabled', async () => {
 for (const config of [{ apiFails: true }, { response: {} }, { response: { is_private_account: false } }]) {
  const s = screen(config); await s.render().onValueChange(true);
  assert.equal(s.render().value, false); assert.equal(s.alerts.length, 1); assert.equal(s.saved.length, 0);
 }
});
test('local storage failure does not roll back a successful server update', async () => {
 const s = screen({ storageFails: true }); await s.render().onValueChange(true);
 assert.equal(s.render().value, true); assert.equal(s.alerts.length, 0);
});
test('SQL boolean flags are interpreted correctly and unknown profile state disables the switch', () => {
 assert.equal(screen({ initial: '0' }).render().value, false);
 assert.equal(screen({ initial: '1' }).render().value, true);
 assert.equal(screen({ initial: null }).render().disabled, true);
});
test('private profile posts stay locked for strangers and pending followers, for every role', () => {
 for (const role of ['user', 'psychologist']) for (const follow_status of ['none', 'requested', 'following']) {
  const profile = { role, is_private_account: true, follow_status };
  assert.equal(privacy.profilePostsLocked(profile, false), follow_status !== 'following');
  assert.equal(privacy.profilePostsLocked(profile, true), false);
 }
 assert.equal(privacy.profilePostsLocked({ can_view_posts: false }, false), true);
 assert.equal(privacy.profilePostsLocked({ is_private_account: false }, false), false);
 assert.equal(privacy.profilePostsLocked({ can_view_posts: true }, false, true), true);
});

function postsLoader(context) {
 const source = fs.readFileSync('app/components/ProfileScreen.jsx', 'utf8');
 const ast = ts.createSourceFile('profile.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
 let initializer;
 function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'loadUserPosts') initializer = node.initializer.getText(ast); ts.forEachChild(node, visit); }
 visit(ast);
 const mod = { exports: {} };
 vm.runInNewContext(ts.transpileModule('module.exports = ' + initializer, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  { module: mod, useCallback: fn => fn, ...context });
 return mod.exports;
}
test('actual profile loader honors server locks for psychologists and clears stale posts on errors', async () => {
 let locked, posts, fail = false;
 const loader = postsLoader({
  isOwnProfileRequest: false, isExternalPsychologist: true, profileId: '7', normalizeFeedPost: x => x,
  apiClient: { get: async () => { if (fail) throw Error('offline'); return { data: { items: [], locked: true } }; } },
  setUserPosts: value => { posts = value; }, setPostsLocked: value => { locked = value; }, setPostsLockedMessage() {},
  initialPostsLoadedRef: { current: false }, initialProfileLoadedRef: { current: true }, setInitialSkeletonVisible() {},
 });
 await loader('7'); assert.equal(locked, true); assert.equal(posts.length, 0);
 fail = true; await loader('7'); assert.equal(locked, true); assert.equal(posts.length, 0);
});
