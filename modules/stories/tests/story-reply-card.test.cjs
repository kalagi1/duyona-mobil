/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture({ type = 'image', owner = 2, expired = false, error = false, mine = true } = {}) {
  const now = Date.now(), calls = [], hooks = [], effects = [];
  let cursor = 0;
  const query = { data: [{ user: { id: owner }, serverOffsetMs: 0, items: [{ id: 21, media_type: type, created_at: new Date(now - 1000).toISOString(), expires_at: new Date(now + (expired ? -1 : 60000)).toISOString() }] }], dataUpdatedAt: now, isError: error, isPending: false, refetch: () => { calls.push(['refetch']); } };
  const jsx = (type, props) => ({ type, props });
  const deps = {
    '@expo/vector-icons': { Ionicons: 'Icon' }, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'expo-image': { Image: 'Image' }, 'expo-router': { router: { push: route => calls.push(['open', route]) } },
    react: {
      useState: initial => { const index = cursor++; if (!hooks[index]) hooks[index] = { value: typeof initial === 'function' ? initial() : initial }; return [hooks[index].value, value => { hooks[index].value = typeof value === 'function' ? value(hooks[index].value) : value; }]; },
      useCallback: fn => fn,
      useEffect: (effect, dependencies) => { const index = cursor++, previous = hooks[index]; if (!previous || dependencies.some((value, i) => !Object.is(value, previous.dependencies[i]))) { previous?.cleanup?.(); hooks[index] = { dependencies }; effects.push(() => { hooks[index].cleanup = effect(); }); } },
    },
    'react-native': { ActivityIndicator: 'Spinner', AppState: { addEventListener: () => ({ remove() {} }) }, Keyboard: { dismiss() {} }, Pressable: 'Pressable', StyleSheet: { create: value => value, absoluteFill: {} }, Text: 'Text', View: 'View' },
    './useStoryFeed': { useStoryFeed: () => ({
      ...query, enabled: true, ownerId: 99, refresh: async () => {},
      groups: query.data.filter(group => group.items.some(item => Date.parse(item.expires_at) > Date.now())),
    }) }, '../../../app/src/lib/safeNavigation': { useFocusEffect() {} },
    '../publish/api': { storyFeedKey: id => ['stories', id], getStoryFeed() {} },
    './api': { mediaSource: async (id, kind) => { calls.push(['media', id, kind]); return { uri: `https://api.duyona.com/api/stories/${id}/${kind}`, headers: { Authorization: 'Bearer test' } }; } },
    './feed': load('viewer/feed.ts'),
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../viewer/StoryReplyCard.tsx'), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${code}\n})`, { Date, setTimeout: () => 1, clearTimeout() {} })(name => { if (!(name in deps)) throw Error(name); return deps[name]; }, module, module.exports);
  return { calls, query, render() { cursor = 0; const tree = module.exports.default({ storyId: 21, storyOwnerId: 2, viewerId: 99, mine }); effects.splice(0).forEach(fn => fn()); return tree; }, unmount() { hooks.forEach(hook => hook?.cleanup?.()); } };
}
function nodes(tree) { return !tree || typeof tree !== 'object' ? [] : [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)]; }
test('Story reply renders authenticated photo preview and opens only the referenced Story', async () => {
  const f = fixture(); f.render(); await tick(); const tree = f.render();
  const image = nodes(tree).find(node => node.type === 'Image');
  assert.equal(image.props.cachePolicy, 'none'); assert.equal(image.props.source.headers.Authorization, 'Bearer test');
  assert.match(tree.props.accessibilityLabel, /Hikâyesine yanıt verdin/);
  tree.props.onPress();
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls)), [['media', 21, 'media'], ['open', { pathname: '/story/viewer', params: { userId: '2', storyId: '21', scope: 'profile' } }]]);
  f.unmount();
});
test('received video reply uses a cover, keeps video indication and incoming wording', async () => {
  const f = fixture({ type: 'video', mine: false }); f.render(); await tick(); const tree = f.render();
  assert.deepEqual(f.calls, [['media', 21, 'cover']]);
  assert.match(tree.props.accessibilityLabel, /Hikâyene yanıt verdi.*Videoya bak/);
  assert.ok(nodes(tree).some(node => node.type === 'Icon' && node.props.name === 'play')); f.unmount();
});
test('expired and wrong-owner Stories never fetch media or open a viewer', async () => {
  for (const options of [{ expired: true }, { owner: 3 }]) {
    const f = fixture(options); const tree = f.render(); await tick();
    assert.equal(tree.props.disabled, true); assert.match(tree.props.accessibilityLabel, /artık kullanılamıyor/);
    tree.props.onPress(); assert.deepEqual(f.calls, []); f.unmount();
  }
});
test('feed failures allow retry without exposing cached private media', async () => {
  const f = fixture({ error: true }); const tree = f.render(); await tick();
  assert.match(tree.props.accessibilityLabel, /Tekrar dene/); tree.props.onPress();
  assert.deepEqual(f.calls, [['refetch']]); assert.ok(!nodes(tree).some(node => node.type === 'Image')); f.unmount();
});
test('revoked access removes an already loaded preview on the next feed update', async () => {
  const f = fixture(); f.render(); await tick(); assert.ok(nodes(f.render()).some(node => node.type === 'Image'));
  f.query.data = []; f.query.dataUpdatedAt += 1;
  const tree = f.render(); assert.equal(tree.props.disabled, true); assert.ok(!nodes(tree).some(node => node.type === 'Image')); f.unmount();
});
