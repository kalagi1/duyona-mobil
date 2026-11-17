const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { createRenderer } = require('./helpers/feed-render.cjs');

function profileRoute(params, sessionUser) {
  let activeUserId;
  let loadAccount;
  let onAccountChange;
  const cleanups = [];
  const r = createRenderer(390, 'Açık', {
    react: {
      ...React,
      useMemo: fn => fn(),
      useState: () => [activeUserId, value => { activeUserId = value; }],
      useEffect: effect => { loadAccount = effect; },
    },
    'expo-router': { Redirect: 'Redirect', useLocalSearchParams: () => params },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '../src/lib/safeNavigation': { useIsFocused: () => false },
    '../components/ProfileScreen': { __esModule: true, default: 'ProfileScreen' },
    '../components/ProfileLoadingScreen': { __esModule: true, default: 'ProfileLoadingScreen' },
    '../src/services/accountSessions': {
      getAccountRevision: () => 0,
      isCurrentAccountRevision: revision => revision === 0,
      readActiveAccount: async () => ({ user: sessionUser }),
      subscribeActiveAccount: listener => { onAccountChange = listener; return () => cleanups.push(listener); },
    },
  });
  const render = r.load('app/appointment/detail.jsx').default;
  return {
    render,
    async load() {
      const cleanup = loadAccount();
      await new Promise(resolve => setImmediate(resolve));
      return cleanup;
    },
    switchTo: user => onAccountChange(user),
    cleanups,
  };
}
function initializer(name) {
  const source = fs.readFileSync('app/components/ProfileScreen.jsx', 'utf8');
  const ast = ts.createSourceFile('profile.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let result;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) result = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(result); return result;
}
function evaluate(source, context) {
  const module = { exports: {} };
  vm.runInNewContext(`module.exports = ${source}`, { module, ...context });
  return module.exports;
}
test('ID-only Story mentions resolve through the user profile API and use fetched identity', async () => {
  const route = await destination({ id: '16' });
  assert.equal(route.props.profileRole, 'user');
  const calls = [], person = { id: 16, role: 'user', name: 'Zehra Sena', full_name: 'Zehra Sena', username: 'zehra', profile_image: 'photos/zehra.jpg' };
  let profile;
  const refresh = evaluate(initializer('loadProfile'), {
    useCallback: fn => fn, isOwnProfileRequest: false, forceOwnProfile: false,
    profileId: route.props.profileId, initialProfile: route.props.initialProfile, isExternalPsychologist: route.props.profileRole === 'psychologist',
    ownProfileData: null, refetchOwnProfile() {},
    apiClient: { get: async endpoint => { calls.push(endpoint); return { data: person }; } },
    setProfile: value => { profile = value; }, setInitialSkeletonVisible() {},
    initialProfileLoadedRef: { current: false }, initialPostsLoadedRef: { current: true },
  });
  await refresh();
  assert.deepEqual(calls, ['/users/16/profile']);
  assert.equal(profile, person);
  assert.equal(profile.name, 'Zehra Sena'); assert.equal(profile.username, 'zehra');
  assert.equal(profile.profile_image, 'photos/zehra.jpg');
});
async function destination(params) {
  const route = profileRoute(params, { id: 7 });
  route.render();
  await route.load();
  return route.render().props.children.find(child => child?.type === 'ProfileScreen');
}

test('comment mention identity is retained while loading and each user gets separate screen state', async () => {
  const first = await destination({ id: '16', name: 'Zehra Sena', username: '@zehra', avatar_url: 'photos/16.jpg' });
  assert.equal(first.props.initialProfile.username, 'zehra');
  assert.equal(first.props.initialProfile.full_name, 'Zehra Sena');
  assert.equal(first.props.initialProfile.avatar_url, 'photos/16.jpg');
  assert.notEqual(first.key, (await destination({ id: '17' })).key);
  assert.equal((await destination({ id: '18', role: 'psychologist' })).props.profileRole, 'psychologist');
});
test('the active user never renders as an external profile and enters the bottom bar profile route', async () => {
  const own = profileRoute({ id: '16', role: 'user' }, { id: 16 });
  assert.equal(own.render().type, 'ProfileLoadingScreen');
  const cleanup = await own.load();
  assert.equal(own.render().type, 'Redirect');
  assert.equal(own.render().props.href, '/profile');
  own.switchTo({ id: 17 });
  assert.equal(own.render().props.children[1].props.profileId, '16');
  cleanup();
  assert.equal(own.cleanups.length, 1);
});
test('profile avatar resolves relative storage paths and preserves external URLs', () => {
  const { resolveMediaUrl } = createRenderer().load('app/src/lib/mediaUrl.js');
  for (const raw of ['photos/avatar.jpg', 'storage/photos/avatar.jpg', '/storage/photos/avatar.jpg']) {
    const url = evaluate(initializer('profileImageUrl'), { useMemo: fn => fn(), profile: { profile_image: raw }, resolveMediaUrl });
    assert.equal(url, 'https://example.test/storage/photos/avatar.jpg');
  }
  const fallback = evaluate(initializer('profileImageUrl'), { useMemo: fn => fn(), profile: { profile_image: null, avatar_url: 'https://images.example/avatar.jpg' }, resolveMediaUrl });
  assert.equal(fallback, 'https://images.example/avatar.jpg');
});
