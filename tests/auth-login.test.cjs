const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const babel = require('@babel/core');
const axios = require('axios');

const account = id => ({
  access_token: `test-access-${id}`,
  refresh_token: `test-refresh-${id}`,
  user: { id, username: `deniz${id}` },
});

function setup(adapter, active, { secureStoreAvailable = true } = {}) {
  const data = new Map(active ? [
    ['access_token', active.access_token], ['refresh_token', active.refresh_token], ['user', JSON.stringify(active.user)],
  ] : []);
  const secure = new Map(), cache = new Map(), calls = [], push = [];
  const mocks = {
    expo: { requireOptionalNativeModule: () => secureStoreAvailable ? {} : null },
    '@react-native-async-storage/async-storage': {
      getItem: async key => data.get(key) ?? null,
      setItem: async (key, value) => data.set(key, value),
      removeItem: async key => data.delete(key),
      multiGet: async keys => keys.map(key => [key, data.get(key) ?? null]),
      multiSet: async entries => entries.forEach(([key, value]) => data.set(key, value)),
      multiRemove: async keys => keys.forEach(key => data.delete(key)),
    },
    'expo-secure-store': {
      setItemAsync: async (key, value) => secure.set(key, value),
      getItemAsync: async key => secure.get(key),
      deleteItemAsync: async key => secure.delete(key),
    },
    'react-native': { Platform: { OS: 'ios' } },
    '../config/api': { API_CONFIG: { BASE_URL: 'https://example.invalid', TIMEOUT: 5000 } },
    '../lib/queryClient': { queryClient: { clear: () => cache.clear(), setQueryData: (key, value) => cache.set(key.join('/'), value) } },
    './pushNotifications': { unregisterPushToken: async () => push.push(JSON.parse(data.get('user')).id) },
    axios: { create: options => axios.create({ ...options, async adapter(config) {
      calls.push(config);
      const result = await adapter(config);
      return { data: result, status: 200, statusText: 'OK', headers: {}, config };
    } }) },
  };
  const modules = new Map();
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports;
    const { code } = babel.transformSync(fs.readFileSync(file, 'utf8'), {
      babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'],
    });
    const module = { exports: {} };
    modules.set(file, module);
    vm.runInThisContext('(function(require,module,exports){' + code + '\n})')(
      name => Object.hasOwn(mocks, name) ? mocks[name] : load(path.join(path.dirname(file), name + '.js')),
      module, module.exports,
    );
    return module.exports;
  }
  const auth = load('app/src/services/authService.js');
  const sessions = load('app/src/services/accountSessions.js');
  return { auth, sessions, data, secure, cache, calls, push, api: load('app/src/lib/apiClient.js').default, guard: load('app/src/services/sessionGuard.js') };
}

function reject(config, status, data) {
  throw new axios.AxiosError('Test server response', 'ERR_BAD_REQUEST', config, null, { status, data });
}

for (const [input, expected] of [['  DenizTest  ', 'DenizTest'], ['  DENIZ@EXAMPLE.TEST  ', 'deniz@example.test']]) {
  test(`login accepts ${expected.includes('@') ? 'email' : 'username'} and retains the session`, async () => {
    const r = setup(async () => account(12));
    await r.auth.login(input, ' test password ');
    assert.equal(r.calls[0].url, '/login');
    assert.deepEqual(JSON.parse(r.calls[0].data), { identifier: expected, password: ' test password ' });
    assert.equal(r.calls[0].headers.Authorization, undefined);
    assert.equal(r.data.get('access_token'), 'test-access-12');
    assert.equal(JSON.parse(r.data.get('user')).id, 12);
  });
}

test('adding another account saves the legacy session and switches back using only its own credentials', async () => {
  const r = setup(async request => {
    if (request.url === '/login') return account(2);
    assert.equal(request.url, '/profile');
    assert.equal(request.headers.Authorization, 'Bearer test-access-1');
    return account(1).user;
  }, account(1));

  r.cache.set('private', 'account 1');
  await r.auth.login('other', 'password');
  assert.equal(r.cache.has('private'), false);
  assert.equal(r.cache.get('profile').id, 2);
  assert.deepEqual(r.push, [1]);
  assert.match(r.secure.get('duyona.account.1'), /test-refresh-1/);
  assert.doesNotMatch(r.data.get('@duyona_saved_accounts'), /test-(access|refresh)/);
  assert.deepEqual((await r.sessions.listAccounts()).map(item => [item.id, Boolean(item.active)]), [['2', true], ['1', false]]);

  await r.auth.switchAccount('1');
  assert.equal((await r.sessions.readActiveAccount()).user.id, 1);
  assert.equal(r.cache.get('profile').id, 1);
  assert.equal(r.secure.has('duyona.account.1'), false);
  assert.match(r.secure.get('duyona.account.2'), /test-refresh-2/);
});

test('an older build without SecureStore keeps the current account and rejects add-account before signing in', async () => {
  const r = setup(async () => account(2), account(1), { secureStoreAvailable: false });
  await assert.rejects(r.auth.login('other', 'password', { addingAccount: true }), { code: 'ACCOUNT_STORAGE_UNAVAILABLE' });
  assert.equal(r.calls.length, 0);
  assert.equal((await r.sessions.readActiveAccount()).user.id, 1);
  assert.deepEqual(r.push, []);
});

test('saved account refresh rotates its own tokens, while rejected accounts leave the current session intact', async () => {
  let denied = false;
  const r = setup(async request => {
    if (request.url === '/login') return account(2);
    if (request.url === '/profile') reject(request, 401);
    assert.equal(request.url, '/refresh-token');
    assert.equal(request.headers.Authorization, 'Bearer test-access-1');
    assert.equal(JSON.parse(request.data).refresh_token, 'test-refresh-1');
    if (denied) reject(request, 401);
    return { ...account(1), access_token: 'rotated-access-1', refresh_token: 'rotated-refresh-1' };
  }, account(1));

  await r.auth.login('other', 'password');
  denied = true;
  await assert.rejects(r.auth.switchAccount('1'), { code: 'ACCOUNT_REAUTH_REQUIRED' });
  assert.equal((await r.sessions.readActiveAccount()).user.id, 2);
  denied = false;
  await r.auth.switchAccount('1');
  assert.equal((await r.sessions.readActiveAccount()).refreshToken, 'rotated-refresh-1');
});

test('switching waits for a rotating refresh and ignores old account responses', async () => {
  let releaseRefresh, releaseRequest, beginRefresh, beginRequest;
  const startedRefresh = new Promise(resolve => { beginRefresh = resolve; });
  const startedRequest = new Promise(resolve => { beginRequest = resolve; });
  const r = setup(async request => {
    if (request.url === '/login') return account(2);
    if (request.url === '/slow') {
      beginRequest();
      await new Promise(resolve => { releaseRequest = resolve; });
      return { user: 1 };
    }
    if (request.url === '/refresh-token') {
      beginRefresh();
      await new Promise(resolve => { releaseRefresh = resolve; });
      return { ...account(1), access_token: 'rotated-access-1', refresh_token: 'rotated-refresh-1' };
    }
    reject(request, 401);
  }, account(1));

  const oldResponse = r.api.get('/slow');
  await startedRequest;
  const rotating = r.api.get('/protected').catch(() => {});
  await startedRefresh;
  const login = r.auth.login('other', 'password');
  releaseRefresh();
  await login;
  assert.match(r.secure.get('duyona.account.1'), /rotated-refresh-1/);
  releaseRequest();
  await assert.rejects(oldResponse, { code: 'ACCOUNT_CHANGED' });
  await rotating;
  assert.equal((await r.sessions.readActiveAccount()).user.id, 2);
  assert.equal(await r.sessions.saveActiveProfile({ id: 1, name: 'Stale' }, 0), false);
});

test('logout removes the active account but preserves separately stored accounts', async () => {
  const r = setup(async () => account(2), account(1));
  await r.auth.login('other', 'password');
  await r.guard.forceLogout();
  assert.equal(await r.sessions.readActiveAccount(), null);
  assert.deepEqual((await r.sessions.listAccounts()).map(entry => entry.id), ['1']);
  assert.equal(r.secure.has('duyona.account.1'), true);
});

test('temporary refresh failures preserve the active account and allow the next request to renew it', async () => {
  const failures = [401, 403, 429, 503];
  const r = setup(async request => {
    if (request.url === '/refresh-token') {
      if (failures.length) reject(request, failures.shift());
      return { ...account(1), access_token: 'renewed-access' };
    }
    if (request.headers.Authorization !== 'Bearer renewed-access') reject(request, 401);
    return { ok: true };
  }, account(1));

  for (const status of [...failures]) {
    await assert.rejects(r.api.get('/protected'), error => error.response.status === status);
    assert.equal((await r.sessions.readActiveAccount()).user.id, 1);
  }
  assert.deepEqual((await r.api.get('/protected')).data, { ok: true });
  assert.equal((await r.sessions.readActiveAccount()).refreshToken, 'test-refresh-1');
});

test('late unauthorized responses retry with the newly saved access credential without refreshing twice', async () => {
  let release, markStarted;
  const hold = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { markStarted = resolve; });
  const r = setup(async request => {
    if (request.url === '/refresh-token') return { ...account(1), access_token: 'renewed-access' };
    if (request.headers.Authorization === 'Bearer renewed-access') return { ok: true };
    if (request.url === '/slow') { markStarted(); await hold; }
    reject(request, 401);
  }, account(1));
  const slow = r.api.get('/slow');
  await started;
  await r.api.get('/protected');
  release();
  assert.deepEqual((await slow).data, { ok: true });
  assert.equal(r.calls.filter(request => request.url === '/refresh-token').length, 1);
});

test('confirmed refresh expiry ends the session', async () => {
  const r = setup(async request => {
    reject(request, 401, request.url === '/refresh-token' ? { code: 'REFRESH_TOKEN_EXPIRED' } : null);
  }, account(1));
  await assert.rejects(r.api.get('/protected'));
  assert.equal(await r.sessions.readActiveAccount(), null);
});

test('explicit logout opens the most recently used restorable account and revokes only the outgoing account', async () => {
  let loginId = 1;
  const r = setup(async request => {
    if (request.url === '/login') return account(++loginId);
    if (request.url === '/profile') {
      assert.equal(request.headers.Authorization, 'Bearer test-access-2');
      return account(2).user;
    }
    assert.equal(request.url, '/logout');
    assert.equal(request.headers.Authorization, 'Bearer test-access-3');
    return {};
  }, account(1));
  await r.auth.login('second', 'password');
  await r.auth.login('third', 'password');

  const transitions = [], forced = [];
  r.sessions.subscribeActiveAccount(user => transitions.push(user?.id));
  r.guard.subscribeForcedLogout(notice => forced.push(notice));
  assert.equal((await r.auth.logout()).id, 2);
  assert.deepEqual(transitions, [2]);
  assert.deepEqual(forced, []);
  assert.deepEqual(r.push, [1, 2, 3]);
  assert.equal(r.cache.get('profile').id, 2);
  assert.deepEqual((await r.sessions.listAccounts()).map(entry => entry.id), ['2', '1']);
  assert.deepEqual([...r.secure.keys()], ['duyona.account.1']);
});

test('explicit logout skips rejected saved accounts and refreshes the first usable one', async () => {
  let loginId = 1;
  const r = setup(async request => {
    if (request.url === '/login') return account(++loginId);
    if (request.url === '/profile') reject(request, request.headers.Authorization.endsWith('-2') ? 403 : 401);
    if (request.url === '/refresh-token') {
      assert.equal(request.headers.Authorization, 'Bearer test-access-1');
      return { ...account(1), access_token: 'renewed-access-1' };
    }
    assert.equal(request.url, '/logout');
    reject(request, 401);
  }, account(1));
  await r.auth.login('second', 'password');
  await r.auth.login('third', 'password');

  assert.equal((await r.auth.logout()).id, 1);
  assert.equal((await r.sessions.readActiveAccount()).accessToken, 'renewed-access-1');
  assert.deepEqual((await r.sessions.listAccounts()).map(entry => entry.id), ['1', '2']);
});

test('explicit logout with no restorable account returns to the sign-in flow', async () => {
  const r = setup(async request => {
    assert.equal(request.url, '/logout');
    assert.equal(request.headers.Authorization, 'Bearer test-access-1');
    return {};
  }, account(1));
  const forced = [];
  r.guard.subscribeForcedLogout(notice => forced.push(notice));
  assert.equal(await r.auth.logout(), null);
  assert.equal(await r.sessions.readActiveAccount(), null);
  assert.deepEqual(forced, [null]);
});
