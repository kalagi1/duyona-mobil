const test = require('node:test');
const assert = require('node:assert/strict');
const { createRenderer } = require('./helpers/feed-render.cjs');
const { createDeviceNetworkMonitor } = createRenderer().load('app/src/lib/deviceNetwork.js');
const { requestFailureMessage } = createRenderer().load('app/src/lib/requestFailure.js');
const tick = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
function setup(initial = { isConnected: true, type: 'wifi' }) {
  let device = initial, event, appEvent, fetches = 0, removed = 0, refreshResult;
  const timers = new Map(), statuses = [];
  let timerId = 0;
  const netInfo = {
    addEventListener: fn => { event = fn; return () => removed++; },
    fetch: async () => { fetches++; if (device instanceof Error) throw device; return device; },
    refresh: async () => { if (refreshResult) return refreshResult; if (device instanceof Error) throw device; return device; },
  };
  const monitor = createDeviceNetworkMonitor({
    netInfo, appState: { currentState: 'active', addEventListener: (_, fn) => { appEvent = fn; return { remove: () => removed++ }; } },
    onStatus: status => statuses.push(status), schedule: (fn, delay) => { assert.equal(delay, 2000); timers.set(++timerId, fn); return timerId; }, cancel: id => timers.delete(id),
  });
  return {
    monitor, statuses, timers,
    state(next) { device = next; event(next); },
    device(next) { device = next; },
    app: next => appEvent(next),
    refreshResult: next => { refreshResult = next; },
    fetches: () => fetches, removed: () => removed,
    async flush() { const pending = [...timers.values()]; timers.clear(); for (const fn of pending) await fn(); await tick(); },
  };
}

for (const type of ['wifi', 'cellular']) test(`${type}: failed/unknown reachability does not mean device offline`, async () => {
  const r = setup({ type, isConnected: true, isInternetReachable: false });
  await tick();
  r.state({ type, isConnected: true, isInternetReachable: null });
  await r.flush();
  assert.deepEqual(r.statuses, ['connected']);
  assert.equal(r.fetches(), 0);
  r.monitor.stop();
});

test('unknown startup and unsuccessful probes never create an offline warning', async () => {
  const r = setup({ isConnected: null });
  await tick();
  r.device(Error('probe failed'));
  await r.monitor.refresh();
  assert.deepEqual(r.statuses, []);
  assert.equal(r.timers.size, 0);
});

test('Wi-Fi to cellular transient disconnect is suppressed and recovery cancels confirmation', async () => {
  const r = setup(); await tick();
  r.state({ type: 'none', isConnected: false });
  assert.equal(r.timers.size, 1);
  assert.deepEqual(r.statuses, ['connected']);
  r.state({ type: 'cellular', isConnected: true, isInternetReachable: false });
  await r.flush();
  assert.equal(r.timers.size, 0);
  assert.ok(!r.statuses.includes('offline'));
});

test('persistent device disconnection is confirmed, then manual retry clears the banner', async () => {
  const r = setup(); await tick();
  r.state({ isConnected: false });
  await r.flush();
  assert.deepEqual(r.statuses, ['connected', 'offline']);
  assert.equal(r.fetches(), 1);
  r.device({ isConnected: true, type: 'cellular' });
  await r.monitor.refresh();
  assert.deepEqual(r.statuses, ['connected', 'offline', 'connected']);
});

test('stale disconnected event is rechecked before displaying offline', async () => {
  const r = setup(); await tick();
  r.state({ isConnected: false });
  r.device({ isConnected: true, type: 'wifi' });
  await r.flush();
  assert.deepEqual(r.statuses, ['connected']);
});

test('background clears stale warning and foreground refreshes device state', async () => {
  const r = setup(); await tick();
  r.state({ isConnected: false }); await r.flush();
  r.app('background');
  assert.equal(r.statuses.at(-1), 'unknown');
  r.state({ isConnected: false });
  assert.equal(r.timers.size, 0);
  r.device({ type: 'wifi', isConnected: true });
  r.app('active'); await tick();
  assert.equal(r.statuses.at(-1), 'connected');
});

test('late probe responses cannot override newer network events or unmounted state', async () => {
  const r = setup(); await tick();
  let finish;
  r.refreshResult(new Promise(resolve => { finish = resolve; }));
  const pending = r.monitor.refresh();
  r.state({ type: 'cellular', isConnected: true });
  finish({ isConnected: false }); await pending;
  assert.equal(r.timers.size, 0);
  r.state({ isConnected: false });
  r.monitor.stop(); await r.flush();
  assert.equal(r.removed(), 2);
  assert.ok(!r.statuses.includes('offline'));
});

test('API timeout, HTTP errors and transport failures have separate retry messages', () => {
  assert.match(requestFailureMessage({ code: 'ECONNABORTED' }), /zamanında yanıt vermedi/);
  assert.match(requestFailureMessage({ code: 'ETIMEDOUT' }), /zamanında yanıt vermedi/);
  assert.match(requestFailureMessage({ response: { status: 503 }, code: 'ERR_NETWORK' }), /Sunucuda geçici/);
  assert.match(requestFailureMessage({ response: { status: 429 } }), /Çok fazla istek/);
  assert.match(requestFailureMessage({ response: { status: 401 } }), /oturumunu/);
  assert.match(requestFailureMessage({ code: 'ERR_NETWORK' }), /Sunucuya bağlantı kurulamadı/);
  for (const error of [{}, { code: 'ERR_NETWORK' }, { code: 'ECONNABORTED' }, { response: { status: 500 } }]) {
    assert.ok(!requestFailureMessage(error).includes('İnternet bağlantınız yok'));
  }
});

test('messages displays a timeout separately, preserves existing conversations and recovers on retry', async () => {
  const fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm');
  const source = fs.readFileSync('app/messages/index.jsx', 'utf8');
  const ast = ts.createSourceFile('messages.jsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  let initializer;
  function visit(node) { if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'loadData') initializer = node.initializer.getText(ast); ts.forEachChild(node, visit); }
  visit(ast); assert.ok(initializer);
  let fail = true;
  const state = { conversations: [{ id: 'existing' }] };
  const mod = { exports: {} };
  const js = ts.transpileModule('module.exports = ' + initializer, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(js, {
    module: mod, exports: mod.exports, useCallback: fn => fn,
    loadingRef: { current: false }, requestFailureMessage,
    fetchCurrentUser: async () => ({ id: '1' }),
    fetchConversations: async () => { if (fail) throw { code: 'ECONNABORTED' }; return [{ id: 'updated' }]; },
    fetchConversationRequests: async () => [],
    setMe() {}, setRequests() {}, setLoading() {}, setRefreshing() {},
    setConversations: value => { state.conversations = value; }, setLoadError: value => { state.error = value; },
  });
  await mod.exports(false);
  assert.match(state.error, /zamanında yanıt vermedi/);
  assert.equal(state.conversations[0].id, 'existing');
  fail = false;
  await mod.exports(false);
  assert.equal(state.error, false);
  assert.equal(state.conversations[0].id, 'updated');
});
