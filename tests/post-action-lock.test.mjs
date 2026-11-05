import test from 'node:test';
import assert from 'node:assert/strict';
import { runPostAction } from '../app/src/lib/postActionLock.js';
test('feed and viewer taps for the same action share one request and unlock after failures', async () => {
  let resolve, calls = 0;
  const first = runPostAction(1,'like',()=> { calls++; return new Promise(done=>{resolve=done;}); });
  const duplicate = runPostAction(1,'like',()=>{calls++;});
  assert.equal(first,duplicate);
  await Promise.resolve(); assert.equal(calls,1); resolve(); await first;
  await assert.rejects(runPostAction(1,'like',()=>Promise.reject(Error('offline'))));
  await runPostAction(1,'like',()=>{calls++;});
  assert.equal(calls,2);
});
