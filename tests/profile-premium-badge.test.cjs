const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const { renderToStaticMarkup } = require('react-dom/server');
const { createRenderer } = require('./helpers/feed-render.cjs');
const { watchProfileMembership } = createRenderer().load('app/src/lib/profileMembershipRefresh.js');

function loadProfile(context) {
  const source = fs.readFileSync('app/components/ProfileScreen.jsx', 'utf8');
  const ast = ts.createSourceFile('profile.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let initializer;
  function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'loadProfile') initializer = node.initializer.getText(ast); ts.forEachChild(node, visit); }
  visit(ast); assert.ok(initializer);
  const mod = { exports: {} };
  vm.runInNewContext(ts.transpileModule('module.exports = ' + initializer, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports, useCallback: fn => fn, ...context });
  return mod.exports;
}

for (const kind of ['own', 'user', 'psychologist']) test(`${kind} profile preserves verified active, inactive and renewed badge state`, async () => {
  const own = kind === 'own';
  const r = createRenderer();
  const Badge = r.load('app/components/PremiumBadge.jsx').default;
  let profile;
  let next = { id: 2, name: 'Deniz', is_premium: true, premium_until: '2099-01-01T00:00:00Z' };
  const refresh = loadProfile({
    isOwnProfileRequest: own, forceOwnProfile: false, profileId: own ? null : '2', isExternalPsychologist: kind === 'psychologist',
    ownProfileData: null, refetchOwnProfile: async () => ({ data: next }), initialProfile: null,
    apiClient: { get: async endpoint => ({ data: endpoint.startsWith('/users/') ? next : { id: 2, name: 'Deniz' } }) },
    mergePsychologistSettingsIntoProfile: async value => value,
    setProfile: value => { profile = value; }, setStoredRole() {}, setInitialSkeletonVisible() {},
    initialProfileLoadedRef: { current: false }, initialPostsLoadedRef: { current: true },
  });
  async function visible(expected) {
    await refresh();
    const html = renderToStaticMarkup(React.createElement(Badge, { user: profile, variant: 'profile' }));
    assert.equal(html.includes('PREMIUM'), expected);
  }
  await visible(true);
  next = { ...next, is_premium: false, premium_until: null }; await visible(false);
  next = { ...next, is_premium: true, premium_until: '2000-01-01T00:00:00Z' }; await visible(false);
  next = { ...next, premium_until: '2099-02-01T00:00:00Z' }; await visible(true);
  assert.equal(profile.premium_until, next.premium_until);
});

test('badge validates flags and accepts SQL-format dates without treating malformed dates as active', () => {
  const { isPremiumActive } = createRenderer().load('app/components/PremiumBadge.jsx');
  for (const is_premium of [false, 0, '0', undefined]) assert.equal(isPremiumActive({ is_premium, premium_until: '2099-01-01' }), false);
  for (const is_premium of [true, 1, '1']) assert.equal(isPremiumActive({ is_premium, premium_until: '2099-01-01 12:00:00' }), true);
  assert.equal(isPremiumActive({ is_premium: true, premium_until: 'bad-date' }), false);
});

test('open profile badge expires on its timer and reappears after verified renewal', () => {
  let effect, revision = 0, now = 1000, timer, foreground;
  const r = createRenderer(390, 'Açık', {
    react: { ...React, useState: () => [revision, update => { revision = update(revision); }], useEffect: fn => { effect = fn; } },
    'react-native': { ...require('react-native-web'), AppState: { addEventListener: (_, fn) => { foreground = fn; return { remove() {} }; } } },
  });
  const Badge = r.load('app/components/PremiumBadge.jsx').default;
  const originalNow = Date.now, originalSet = global.setTimeout, originalClear = global.clearTimeout;
  Date.now = () => now;
  global.setTimeout = (fn, delay) => { timer = { fn, delay }; return 1; };
  global.clearTimeout = () => {};
  try {
    const user = { is_premium: true, premium_until: new Date(2000).toISOString() };
    assert.ok(Badge({ user, variant: 'profile' }));
    const cleanup = effect();
    assert.equal(timer.delay, 1001);
    now = 2001; timer.fn();
    assert.equal(revision, 1);
    assert.equal(Badge({ user, variant: 'profile' }), null);
    cleanup();
    assert.ok(Badge({ user: { ...user, premium_until: new Date(4000).toISOString() }, variant: 'profile' }));
    const cleanupRenewal = effect();
    now = 5000; foreground('active');
    assert.equal(revision, 2);
    cleanupRenewal();
  } finally { Date.now = originalNow; global.setTimeout = originalSet; global.clearTimeout = originalClear; }
});

test('profile refresh handles focus, renewal polling and foreground without polling hidden screens', async () => {
  const events = new Map(), timers = new Map();
  let appEvent, calls = 0, nextTimer = 0;
  const stop = watchProfileMembership({
    navigation: { isFocused: () => true, addListener: (name, fn) => { events.set(name, fn); return () => events.delete(name); } },
    appState: { currentState: 'active', addEventListener: (_, fn) => { appEvent = fn; return { remove() {} }; } },
    refresh: async () => { calls++; }, repeat: (fn, delay) => { assert.equal(delay, 60000); timers.set(++nextTimer, fn); return nextTimer; }, cancel: id => timers.delete(id),
  });
  await [...timers.values()][0](); assert.equal(calls, 1);
  events.get('blur')(); assert.equal(timers.size, 0);
  appEvent('background'); appEvent('active'); await Promise.resolve(); assert.equal(calls, 1);
  events.get('focus')(); await Promise.resolve(); assert.equal(calls, 2);
  appEvent('background'); assert.equal(timers.size, 0);
  appEvent('active'); await Promise.resolve(); assert.equal(calls, 3);
  stop(); assert.equal(timers.size, 0); assert.equal(events.size, 0);
});

test('failed external profile refresh keeps that profile and never loads the signed-in user badge', async () => {
  let current = { id: 2, is_premium: false };
  const refresh = loadProfile({
    isOwnProfileRequest: false, forceOwnProfile: false, profileId: '2', isExternalPsychologist: true,
    ownProfileData: null, refetchOwnProfile() {}, initialProfile: { id: 2, name: 'Deniz' },
    apiClient: { get: async () => { throw Error('timeout'); } },
    setProfile: update => { current = typeof update === 'function' ? update(current) : update; },
    setInitialSkeletonVisible() {}, initialProfileLoadedRef: { current: false }, initialPostsLoadedRef: { current: true },
  });
  await refresh();
  assert.equal(current.id, 2); assert.equal(current.is_premium, false);
  current = { id: 91, is_premium: true };
  await refresh();
  assert.equal(current.id, 2); assert.equal(current.is_premium, undefined);
});
