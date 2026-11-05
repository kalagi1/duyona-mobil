const test = require('node:test');
const { Buffer } = require('node:buffer');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');
const { loadNext } = require('./runtime.cjs');
const { createCaptureFileStore } = loadNext('media/captureFiles.ts');
const { createCameraMediaAdapter } = loadNext('media/cameraMediaAdapter.ts');
const { storyCoverCrop } = loadNext('core/framing.ts');

async function files(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'duyona-next-capture-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const cacheDirectory = pathToFileURL(directory).href + '/';
  const api = {
    cacheDirectory,
    getInfoAsync: async uri => { try { const s = await fs.stat(fileURLToPath(uri)); return { exists: true, isDirectory: s.isDirectory(), size: s.size, modificationTime: s.mtimeMs / 1000 }; } catch { return { exists: false }; } },
    makeDirectoryAsync: async uri => { await fs.mkdir(fileURLToPath(uri), { recursive: true }); },
    copyAsync: async ({ from, to }) => fs.copyFile(fileURLToPath(from), fileURLToPath(to)),
    deleteAsync: async uri => fs.rm(fileURLToPath(uri), { recursive: true, force: true }),
    readDirectoryAsync: async uri => fs.readdir(fileURLToPath(uri)),
  };
  await fs.mkdir(path.join(directory, 'Camera'));
  const raw = cacheDirectory + 'Camera/source.jpg'; await fs.writeFile(fileURLToPath(raw), Buffer.from([255, 216, 255, 217]));
  return { directory, api, raw };
}
const reader = { photo: async () => ({ width: 4032, height: 3024, mime: 'image/jpeg' }), video: async () => ({ width: 1080, height: 1920, durationMs: 1400, hasAudio: false, codec: 'avc1', rotation: 90 }) };
test('real file copy is verified, source is released and only owned cache is deleted', async t => {
  const { api, raw } = await files(t), store = createCaptureFileStore(api, 'session-1');
  const saved = await store.adopt(raw, 'shot-1', 'jpg'); assert.equal(saved.bytes, 4);
  assert.equal((await api.getInfoAsync(saved.uri)).exists, true); assert.equal((await api.getInfoAsync(raw)).exists, false);
  const album = api.cacheDirectory + 'my-gallery.jpg'; await fs.writeFile(fileURLToPath(album), 'original');
  await store.remove(album); await store.releaseCameraSource(album); await store.close();
  assert.equal((await api.getInfoAsync(album)).exists, true); assert.equal((await api.getInfoAsync(saved.uri)).exists, false);
  await assert.rejects(store.adopt(album, 'late', 'jpg'));
});
test('missing, empty, external and traversal sources cannot become a successful capture', async t => {
  const { api } = await files(t), store = createCaptureFileStore(api, 'session');
  for (const uri of [api.cacheDirectory + 'missing.jpg', 'ph://album', 'file:///outside.jpg']) await assert.rejects(store.adopt(uri, 'shot', 'jpg'));
  await assert.rejects(store.adopt(api.cacheDirectory + 'Camera/source.jpg', '../other', 'jpg'));
  const original = api.cacheDirectory + 'Camera/keep.jpg'; await fs.writeFile(fileURLToPath(original), 'keep');
  await store.remove(api.cacheDirectory + 'stories-next-capture/session/../../Camera/keep.jpg');
  assert.equal((await api.getInfoAsync(original)).exists, true); await store.close();
});
test('failed/partial copy is removed and cannot reach the preview adapter', async t => {
  const { api, raw } = await files(t);
  const bad = { ...api, copyAsync: async ({ to }) => fs.writeFile(fileURLToPath(to), 'x') };
  const store = createCaptureFileStore(bad, 'partial'); await assert.rejects(store.adopt(raw, 'shot', 'jpg'));
  assert.equal((await api.getInfoAsync(api.cacheDirectory + 'stories-next-capture/partial/shot.jpg')).exists, false); await store.close();
});
test('closing during a pending copy prevents late ownership or recreated files', async t => {
  const { api, raw } = await files(t); let resolve, entered;
  const started = new Promise(r => { entered = r; });
  const store = createCaptureFileStore({ ...api, copyAsync: async args => { entered(); await new Promise(r => { resolve = r; }); await api.copyAsync(args); } }, 'closing');
  const job = store.adopt(raw, 'shot', 'jpg'); const assertion = assert.rejects(job); await started;
  const closed = store.close(); resolve(); await assertion; await closed;
  assert.equal((await api.getInfoAsync(api.cacheDirectory + 'stories-next-capture/closing/')).exists, false);
});
test('media adapter retains oriented source dimensions, metadata and normalized center crop', async t => {
  const { api, raw } = await files(t), store = createCaptureFileStore(api, 'photo'), adapter = createCameraMediaAdapter(store, reader);
  const doc = await adapter.prepare({ uri: raw, exif: { Orientation: 1 } }, 'image', { facing: 'back', silent: false, signal: new AbortController().signal });
  assert.equal(doc.media.width, 4032); assert.equal(doc.media.height, 3024); assert.equal(doc.media.capture.mimeVerified, true); assert.equal(doc.media.capture.orientation, 'landscape');
  assert.deepEqual(doc.media.capture.framing.crop, storyCoverCrop(4032, 3024));
  assert.equal(doc.media.capture.temporary.ownerId, 'photo'); assert.ok(doc.media.uri.includes('stories-next-capture/photo/')); await store.close();
});
test('video adapter uses probed duration/audio/rotation and rejects invalid/silent audio', async t => {
  const { api, raw } = await files(t), store = createCaptureFileStore(api, 'video');
  const adapter = createCameraMediaAdapter(store, reader);
  const doc = await adapter.prepare({ uri: raw }, 'video', { facing: 'front', silent: true, signal: new AbortController().signal });
  assert.equal(doc.media.durationMs, 1400); assert.equal(doc.media.capture.rotationDegrees, 90); assert.equal(doc.media.capture.codec, 'avc1'); assert.equal(doc.media.capture.mirrored, true);
  const other = api.cacheDirectory + 'Camera/bad.mp4'; await fs.writeFile(fileURLToPath(other), 'data');
  const bad = createCameraMediaAdapter(store, { ...reader, video: async () => ({ ...await reader.video(), hasAudio: true }) });
  await assert.rejects(bad.prepare({ uri: other }, 'video', { facing: 'back', silent: true, signal: new AbortController().signal }), /Sessiz/);
  await store.close();
});
test('abort after file adoption removes output; source survives only outside owned camera cache', async t => {
  const { api, raw } = await files(t), store = createCaptureFileStore(api, 'abort'), controller = new AbortController(); controller.abort();
  await assert.rejects(createCameraMediaAdapter(store, reader).prepare({ uri: raw }, 'image', { facing: 'back', silent: false, signal: controller.signal }));
  assert.deepEqual(await api.readDirectoryAsync(api.cacheDirectory + 'stories-next-capture/abort/'), []); await store.close();
});
test('crop/cover is identical for photo and video regardless of sensor aspect/orientation', () => {
  for (const [w, h] of [[4032,3024],[1920,1080],[1080,1920],[3024,4032]]) {
    const c = storyCoverCrop(w, h); assert.ok(Math.abs((c.width*w)/(c.height*h)-9/16) < .00001);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x+c.width <= 1 && c.y+c.height <= 1);
  }
  assert.throws(() => storyCoverCrop(0, 1));
});
test('native adapter releases decoded bitmaps and StrictMode lease replay does not erase active media', async t => {
  const { api, raw } = await files(t); let released = 0;
  const { createNativeCaptureRuntime } = loadNext('media/nativeCapture.ts', {
    'expo-file-system/legacy': { ...api, EncodingType: { Base64: 'base64' }, readAsStringAsync: async uri => (await fs.readFile(fileURLToPath(uri))).subarray(0, 32).toString('base64') },
    'expo-image': { Image: { loadAsync: async () => ({ width: 4032, height: 3024, release() { released++; } }) } },
    'expo-video': {},
    expo: { requireOptionalNativeModule: () => null },
  });
  const runtime = createNativeCaptureRuntime(), first = runtime.retain(); first(); const second = runtime.retain();
  await new Promise(r => setImmediate(r));
  const doc = await runtime.adapter.prepare({ uri: raw }, 'image', { facing: 'back', silent: false, signal: new AbortController().signal });
  assert.equal(released, 1); assert.equal(await runtime.store.exists(doc.media.uri), true);
  second(); for (let n = 0; n < 5; n++) await new Promise(r => setImmediate(r));
  assert.equal(await runtime.store.exists(doc.media.uri), false);
});
