const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const { createRenderer } = require('./helpers/feed-render.cjs');
const { watchProfileMembership } = createRenderer().load('app/src/lib/profileMembershipRefresh.js');

test('room names prefix psychologists once and keep anonymous identities unchanged', () => {
  const { formatRoomParticipantName } = createRenderer().load('app/src/lib/roomParticipant.js');
  const psychologist = { name: 'Deniz', metadata: '{"role":"psychologist"}' };
  assert.equal(formatRoomParticipantName('Deniz', psychologist), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Psk. Deniz', psychologist), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Deniz', null, { role: 'psychologist' }), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Deniz', { metadata: '{"role":"user"}' }), 'Deniz');
  assert.equal(formatRoomParticipantName('Rumuz', null, { role: 'psychologist' }), 'Rumuz');
  assert.equal(formatRoomParticipantName('Rumuz', { ...psychologist, name: 'Rumuz' }), 'Rumuz');
  assert.equal(formatRoomParticipantName('Misafir', psychologist, { is_anonymous: 1 }), 'Misafir');
});

test('a psychologist hosting the room keeps the title when the live participant role is generic', () => {
  const { formatRoomParticipantName } = createRenderer().load('app/src/lib/roomParticipant.js');
  const liveHost = { name: 'Deniz', metadata: '{"role":"room_manager"}' };
  const roomUser = { name: 'Deniz', role: 'room_manager' };
  const psychologistOwner = { name: 'Deniz', role: 'psychologist' };
  assert.equal(formatRoomParticipantName('Deniz', liveHost, roomUser, psychologistOwner), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Deniz', null, roomUser, psychologistOwner), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Psk. Deniz', liveHost, roomUser, psychologistOwner), 'Psk. Deniz');
  assert.equal(formatRoomParticipantName('Deniz', liveHost, roomUser, roomUser), 'Deniz');
  assert.equal(formatRoomParticipantName('Rumuz', liveHost, roomUser, psychologistOwner), 'Rumuz');
});

test('room participants use the diamond badge only with valid LiveKit membership and a visible identity', () => {
  const r = createRenderer();
  const { getRoomParticipantPremium } = r.load('app/src/lib/roomParticipant.js');
  const Badge = r.load('app/components/PremiumBadge.jsx').default;
  const participant = { name: 'Deniz', metadata: '{"is_premium":true,"premium_until":"2099-01-01T00:00:00Z"}' };
  assert.equal(Badge({ user: getRoomParticipantPremium(participant) }).props.name, 'diamond');
  assert.equal(getRoomParticipantPremium({ ...participant, name: 'Rumuz' }), null);
  assert.equal(getRoomParticipantPremium(participant, { is_anonymous: 1 }), null);
  assert.equal(getRoomParticipantPremium(null, { is_premium: true }), null);
  assert.equal(getRoomParticipantPremium({ metadata: 'broken' }), null);
  assert.equal(Badge({ user: getRoomParticipantPremium({ metadata: '{"is_premium":true,"premium_until":"2000-01-01T00:00:00Z"}' }) }), null);
});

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
    const badge = Badge({ user: profile, variant: 'profile' });
    assert.equal(badge?.props.accessibilityLabel, expected ? 'Premium üye' : undefined);
  }
  await visible(true);
  next = { ...next, is_premium: false, premium_until: null }; await visible(false);
  next = { ...next, is_premium: false, has_premium_badge: 1, premium_until: '2000-01-01T00:00:00Z' }; await visible(true);
  next = { ...next, premium_until: '2099-02-01T00:00:00Z' }; await visible(true);
  assert.equal(profile.premium_until, next.premium_until);
});

test('badge validates flags and accepts SQL-format dates without treating malformed dates as active', () => {
  const { isPremiumActive } = createRenderer().load('app/components/PremiumBadge.jsx');
  for (const is_premium of [false, 0, '0', undefined]) assert.equal(isPremiumActive({ is_premium, premium_until: '2099-01-01' }), false);
  for (const is_premium of [true, 1, '1']) assert.equal(isPremiumActive({ is_premium, premium_until: '2099-01-01 12:00:00' }), true);
  assert.equal(isPremiumActive({ is_premium: true, premium_until: 'bad-date' }), false);
});

test('profile badge follows the stored flag while active membership still checks expiry', () => {
  const { default: Badge, isPremiumActive } = createRenderer().load('app/components/PremiumBadge.jsx');
  const user = { is_premium: 1, premium_until: '2000-01-01T00:00:00Z' };
  const profileBadge = Badge({ user, variant: 'profile' });
  assert.equal(profileBadge.props.name, 'diamond');
  assert.deepEqual(profileBadge.props, Badge({ user: { is_premium: 1 } }).props);
  assert.equal(Badge({ user: { ...user, has_premium_badge: false }, variant: 'profile' }), null);
  assert.equal(isPremiumActive(user), false);
  assert.equal(Badge({ user }), null);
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
