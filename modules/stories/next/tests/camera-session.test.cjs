const test = require('node:test');
const assert = require('node:assert/strict');
const { loadNext, document } = require('./runtime.cjs');
const { createCaptureSession } = loadNext('camera/captureSession.ts');
const { cameraPermissionState } = loadNext('camera/permissions.ts');
const { CAPTURE_LIMITS } = loadNext('camera/config.ts');
const tick = async () => { for (let n = 0; n < 4; n++) await new Promise(r => setImmediate(r)); };
const granted = { granted: true, canAskAgain: true, status: 'granted' };
function harness(t, options = {}) {
  const calls = { photo: [], video: [], stop: 0, delivered: [], removed: [], released: [], mic: [] };
  let photoResolve, videoResolve, cameraAccess = options.permission || granted, micAccess = options.microphone || granted;
  const camera = {
    takePictureAsync: opts => { calls.photo.push(opts); return options.deferPhoto ? new Promise(r => { photoResolve = r; }) : Promise.resolve({ uri: 'file:///cache/Camera/photo.jpg' }); },
    recordAsync: opts => { calls.video.push(opts); return new Promise(r => { videoResolve = r; }); },
    stopRecording: () => { calls.stop++; },
  };
  const session = createCaptureSession({
    camera: () => camera, videoAvailable: options.videoAvailable !== false,
    capabilities: async () => options.unknownCapabilities ? null : { front: { available: true, flash: false, zoom: true }, back: { available: true, flash: true, zoom: true } },
    permissions: { camera: async () => cameraAccess, microphone: async request => { calls.mic.push(request); return micAccess; }, available: async () => options.available !== false },
    media: { prepare: options.prepare || (async (raw, kind, opts) => ({ ...document('captured', kind), media: { ...document('captured', kind).media, uri: raw.uri, source: 'camera', muted: opts.silent } })) },
    files: { remove: async uri => calls.removed.push(uri), releaseCameraSource: async uri => calls.released.push(uri) },
    onCapture: doc => calls.delivered.push(doc),
  });
  t.after(() => session.setActive(false));
  return { session, calls, setPermission: p => { cameraAccess = p; }, setMicrophone: p => { micAccess = p; },
    async activate() { session.setActive(true); await tick(); },
    ready() { session.ready(session.getSnapshot().generation); },
    photo() { session.pressIn(); session.pressOut(); session.press(); },
    completePhoto() { photoResolve?.({ uri: 'file:///cache/Camera/photo.jpg' }); },
    completeVideo() { videoResolve?.({ uri: 'file:///cache/Camera/video.mov' }); },
  };
}
test('permission states distinguish required, denied, blocked and granted', async t => {
  for (const [input, expected] of [[{ granted: false, canAskAgain: true, status: 'undetermined' }, 'required'], [{ granted: false, canAskAgain: true, status: 'denied' }, 'denied'], [{ granted: false, canAskAgain: false, status: 'denied' }, 'blocked'], [granted, 'granted']]) {
    assert.equal(cameraPermissionState(input), expected);
    const h = harness(t, { permission: input }); await h.activate(); assert.equal(h.session.getSnapshot().status, expected === 'granted' ? 'starting' : expected);
  }
});
test('no capture before ready; late ready generations cannot enable a new camera', async t => {
  const h = harness(t); await h.activate(); const old = h.session.getSnapshot().generation;
  h.photo(); assert.equal(h.calls.photo.length, 0); h.ready(); h.session.flip();
  h.session.ready(old); assert.equal(h.session.getSnapshot().status, 'starting'); h.ready(); assert.equal(h.session.getSnapshot().facing, 'front');
});
test('one short tap produces exactly one photo and validated media delivery', async t => {
  const h = harness(t, { deferPhoto: true }); await h.activate(); h.ready();
  h.photo(); h.photo(); h.session.press(); assert.equal(h.calls.photo.length, 1); assert.equal(h.session.getSnapshot().status, 'capturing');
  assert.equal(h.calls.photo[0].skipProcessing, false); h.completePhoto(); await tick();
  assert.equal(h.calls.delivered.length, 1); assert.equal(h.calls.delivered[0].media.source, 'camera');
});
test('hold waits for video mode ready; release stops once and waits for finalized file', async t => {
  const h = harness(t); await h.activate(); h.ready(); h.session.pressIn(); h.session.longPress(); await tick();
  assert.equal(h.calls.video.length, 0); assert.equal(h.session.getSnapshot().nativeMode, 'video');
  h.ready(); assert.equal(h.calls.video.length, 1); assert.equal(h.session.getSnapshot().status, 'recording');
  assert.equal(h.calls.video[0].maxFileSize, CAPTURE_LIMITS.maxCaptureBytes);
  h.session.flip(); assert.equal(h.session.getSnapshot().facing, 'back');
  h.session.pressOut(); h.session.press(); h.session.stop(); assert.equal(h.calls.stop, 1);
  assert.equal(h.calls.photo.length, 0); assert.equal(h.calls.delivered.length, 0); assert.equal(h.session.getSnapshot().status, 'stopping');
  h.completeVideo(); await tick(); assert.equal(h.calls.delivered.length, 1); assert.equal(h.calls.delivered[0].media.kind, 'video');
});
test('releasing during video preparation cancels without a photo or a late recording', async t => {
  const h = harness(t); await h.activate(); h.ready(); h.session.pressIn(); h.session.longPress();
  h.session.pressOut(); h.session.press(); await tick(); h.ready();
  assert.equal(h.calls.photo.length, 0); assert.equal(h.calls.video.length, 0);
});
test('microphone denial does not pretend audio recording; silent capture requires explicit choice', async t => {
  const h = harness(t, { microphone: { granted: false, canAskAgain: false, status: 'denied' } });
  await h.activate(); h.ready(); h.session.pressIn(); h.session.longPress(); await tick(); h.session.pressOut();
  assert.equal(h.calls.video.length, 0); assert.equal(h.session.getSnapshot().microphoneDenied, true);
  h.session.allowSilentVideo(); assert.equal(h.session.getSnapshot().silent, true);
  h.session.pressIn(); h.session.longPress(); await tick(); h.ready(); assert.equal(h.calls.video.length, 1);
  h.session.pressOut(); h.completeVideo(); await tick(); assert.equal(h.calls.delivered[0].media.muted, true);
});
test('background stops recording, frees the view and rejects the late file even after resuming', async t => {
  const h = harness(t); await h.activate(); h.ready(); h.session.pressIn(); h.session.longPress(); await tick(); h.ready();
  h.session.setActive(false); assert.equal(h.calls.stop, 1); assert.equal(h.session.getSnapshot().status, 'suspended');
  h.session.setActive(true); await tick(); assert.equal(h.session.getSnapshot().status, 'suspended');
  h.completeVideo(); await tick(); assert.equal(h.calls.delivered.length, 0); assert.equal(h.calls.released.length, 1); assert.equal(h.session.getSnapshot().status, 'starting');
});
test('exit during photo or metadata processing suppresses delivery and cleans owned output', async t => {
  const h = harness(t, { deferPhoto: true }); await h.activate(); h.ready(); h.photo(); h.session.setActive(false); h.completePhoto(); await tick();
  assert.equal(h.calls.delivered.length, 0); assert.equal(h.calls.released.length, 1);
  let complete;
  const p = harness(t, { prepare: () => new Promise(r => { complete = r; }) }); await p.activate(); p.ready(); p.photo(); await tick();
  p.session.setActive(false); complete(document()); await tick(); assert.equal(p.calls.delivered.length, 0); assert.equal(p.calls.removed.length, 1);
});
test('flip/flash/zoom configure real props and reset safely; touch cancellation never takes a photo', async t => {
  const h = harness(t); await h.activate(); h.ready(); h.session.toggleFlash(); assert.equal(h.session.getSnapshot().flash, 'auto');
  h.session.zoom(2); assert.equal(h.session.getSnapshot().zoom, 1); h.session.zoom(NaN); assert.equal(h.session.getSnapshot().zoom, 1);
  h.session.flip(); h.ready(); h.session.toggleFlash(); assert.equal(h.session.getSnapshot().flash, 'off'); assert.equal(h.session.getSnapshot().zoom, 0);
  h.session.pressIn(); h.session.cancelGesture(); h.session.pressOut(); h.session.press(); assert.equal(h.calls.photo.length, 0);
});
test('unavailable/native failures and permission changes on resume are recoverable', async t => {
  const u = harness(t, { available: false }); await u.activate(); assert.equal(u.session.getSnapshot().status, 'unavailable');
  const h = harness(t); await h.activate(); h.session.mountError(h.session.getSnapshot().generation, 'Kamera başka uygulamada'); assert.equal(h.session.getSnapshot().status, 'error');
  h.session.requestPermission(); await tick(); assert.equal(h.session.getSnapshot().status, 'starting');
  h.session.setActive(false); h.setPermission({ granted: false, canAskAgain: false, status: 'denied' }); await h.activate(); assert.equal(h.session.getSnapshot().status, 'blocked');
});
test('duration budget stops once; a stalled finalization becomes an actionable error', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = harness(t); await h.activate(); h.ready(); h.session.pressIn(); h.session.longPress(); await tick(); h.ready();
  t.mock.timers.tick(CAPTURE_LIMITS.maxDurationSeconds * 1000);
  assert.equal(h.calls.stop, 1); assert.equal(h.session.getSnapshot().status, 'stopping');
  t.mock.timers.tick(CAPTURE_LIMITS.finalizationTimeoutMs);
  assert.equal(h.session.getSnapshot().status, 'error'); h.session.requestPermission(); assert.equal(h.session.getSnapshot().status, 'error'); h.completeVideo(); await tick(); assert.equal(h.calls.delivered.length, 0);
});
test('stalled photo times out and its late file is released instead of previewed', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = harness(t, { deferPhoto: true }); await h.activate(); h.ready(); h.photo();
  t.mock.timers.tick(CAPTURE_LIMITS.photoTimeoutMs); assert.equal(h.session.getSnapshot().status, 'error');
  h.completePhoto(); await tick(); assert.equal(h.calls.delivered.length, 0); assert.equal(h.calls.released.length, 1);
});
test('unknown hardware capabilities never expose pretend flash, zoom or camera switching', async t => {
  const h = harness(t, { unknownCapabilities: true }); await h.activate(); h.ready();
  h.session.flip(); h.session.toggleFlash(); h.session.zoom(.7);
  assert.equal(h.session.getSnapshot().facing, 'back'); assert.equal(h.session.getSnapshot().flash, 'off'); assert.equal(h.session.getSnapshot().zoom, 0);
});
