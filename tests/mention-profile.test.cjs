const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { createRenderer } = require('./helpers/feed-render.cjs');

function destination(params) {
  const r = createRenderer(390, 'Açık', {
    react: { ...React, useMemo: fn => fn() },
    'expo-router': { useLocalSearchParams: () => params },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    '../src/lib/safeNavigation': { useIsFocused: () => false },
    '../components/ProfileScreen': { __esModule: true, default: 'ProfileScreen' },
  });
  const route = r.load('app/appointment/detail.jsx').default();
  return route.props.children.find(child => child?.type === 'ProfileScreen');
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
  const route = destination({ id: '16' });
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
test('comment mention identity is retained while loading and each user gets separate screen state', () => {
  const first = destination({ id: '16', name: 'Zehra Sena', username: '@zehra', avatar_url: 'photos/16.jpg' });
  assert.equal(first.props.initialProfile.username, 'zehra');
  assert.equal(first.props.initialProfile.full_name, 'Zehra Sena');
  assert.equal(first.props.initialProfile.avatar_url, 'photos/16.jpg');
  assert.notEqual(first.key, destination({ id: '17' }).key);
  assert.equal(destination({ id: '18', role: 'psychologist' }).props.profileRole, 'psychologist');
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
