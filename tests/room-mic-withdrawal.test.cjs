const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const source = ts.createSourceFile('LiveRoomExperience.tsx',
  fs.readFileSync('app/components/LiveRoomExperience.tsx', 'utf8'),
  ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

function loadFunction(name, context = {}) {
  let initializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) {
      initializer = node.initializer;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(initializer);
  const code = ts.transpileModule(`(${initializer.getText(source)})`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(code, context);
}

const withdrawnRequest = { roomId: 'room-7', userId: '42', request_key: '42-old' };
const nextRequest = { ...withdrawnRequest, request_key: '42-new' };

function setupWithdrawal() {
  const pendingMicRequestRef = { current: withdrawnRequest };
  const withdrawingMicRequestRef = { current: null };
  const updates = [], published = [], messages = [];
  let accept, reject;
  const delivery = new Promise((resolve, fail) => { accept = resolve; reject = fail; });
  const context = {
    pendingMicRequestRef,
    withdrawingMicRequestRef,
    useCallback: callback => callback,
    clearPendingMicRequest: () => { pendingMicRequestRef.current = null; },
    setMicRequestWithdrawing: value => updates.push(value),
    showInfoBanner: message => messages.push(message),
    getAblyClient: () => ({
      connection: { state: 'connected' },
      channels: { get: channel => ({ publish: (event, payload) => {
        published.push([channel, event, payload]);
        return delivery;
      } }) },
    }),
  };
  return {
    withdraw: loadFunction('withdrawMicRequest', context),
    takeDecision: loadFunction('takePendingMicDecision', context),
    pendingMicRequestRef,
    updates, published, messages, accept, reject,
  };
}

test('withdrawing publishes once and discards approvals for that request, even if they arrive while it is being withdrawn', async () => {
  const flow = setupWithdrawal();
  const inFlight = flow.withdraw();
  await flow.withdraw();
  const concurrentApproval = flow.takeDecision(withdrawnRequest.request_key);
  flow.accept();
  await inFlight;
  assert.equal(await concurrentApproval, false);
  assert.equal(flow.pendingMicRequestRef.current, null);
  assert.deepEqual(flow.updates, [true, false]);
  assert.deepEqual(flow.published.map(([channel, event, payload]) => [channel, event, { ...payload }]),
    [['room:mic:room-7', 'mic_request.withdrawn', withdrawnRequest]]);

  flow.pendingMicRequestRef.current = nextRequest;
  assert.equal(await flow.takeDecision(withdrawnRequest.request_key), false);
  assert.equal(await flow.takeDecision(nextRequest.request_key), true);
});

test('the pending request stays available if the withdrawal cannot be delivered', async () => {
  const flow = setupWithdrawal();
  const inFlight = flow.withdraw();
  flow.reject(new Error('offline'));
  await inFlight;
  assert.equal(flow.pendingMicRequestRef.current, withdrawnRequest);
  assert.deepEqual(flow.updates, [true, false]);
  assert.match(flow.messages[0], /geri alınamadı/);
});

test('the moderator removes only the withdrawn request and ignores mismatched senders or rooms', () => {
  const getMicRequestIdentityKey = loadFunction('getMicRequestIdentityKey');
  const pruneMicRequests = loadFunction('pruneMicRequests', { getMicRequestIdentityKey });
  const closedMicRequestKeysRef = { current: new Set() };
  let requests = [withdrawnRequest, nextRequest];
  const onWithdrawn = loadFunction('onMicRequestWithdrawn', {
    isRoomAdmin: true,
    item: { roomId: 'room-7' },
    closedMicRequestKeysRef,
    pruneMicRequests,
    setMicRequests: update => { requests = update(requests); },
  });
  onWithdrawn({ data: withdrawnRequest, clientId: 'user-43' });
  onWithdrawn({ data: { ...withdrawnRequest, roomId: 'room-8' }, clientId: 'user-42' });
  assert.equal(requests.length, 2);

  onWithdrawn({ data: withdrawnRequest, clientId: 'user-42' });
  assert.deepEqual([...requests], [nextRequest]);
  assert.deepEqual([...closedMicRequestKeysRef.current], ['42-old']);
});

test('tapping the pending hand button runs withdrawal', () => {
  let withdrawals = 0;
  const press = loadFunction('handleMicPress', {
    micRequestWithdrawing: false, canUseMicWithoutRequest: false, micRequestPending: true,
    onWithdrawMicRequest: () => withdrawals++,
  });
  press();
  assert.equal(withdrawals, 1);
});
