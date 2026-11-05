/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');

// Exercise real file copies and session recovery with Expo's filesystem boundary
// adapted to Node. This is not native camera/codec validation.
async function fixture(t, emptyCopy = false) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'duyona-camera-storage-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const uri = file => new URL(file).pathname;
  const native = {
    documentDirectory: `file://${dir}/`,
    getFreeDiskStorageAsync: async () => 1024 * 1024 * 1024,
    makeDirectoryAsync: p => fs.mkdir(uri(p), { recursive: true }),
    copyAsync: ({ from, to }) => emptyCopy ? fs.writeFile(uri(to), '') : fs.copyFile(uri(from), uri(to)),
    getInfoAsync: async p => { try { const stat = await fs.stat(uri(p)); return { exists: true, isDirectory: stat.isDirectory(), size: stat.size }; } catch { return { exists: false }; } },
    writeAsStringAsync: (p, value) => fs.writeFile(uri(p), value),
    readAsStringAsync: p => fs.readFile(uri(p), 'utf8'),
    readDirectoryAsync: p => fs.readdir(uri(p)),
    deleteAsync: p => fs.rm(uri(p), { recursive: true, force: true }),
  };
  const module = { exports: {} };
  const code = ts.transpileModule(await fs.readFile(path.join(__dirname, '../storage/captures.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const deps = { '../create/presets': load('create/presets.ts'), '../create/presets': load('create/presets.ts'), 'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async input => ({ uri: input }) }, 'expo-image-manipulator': { SaveFormat: { JPEG: 'jpeg' }, manipulateAsync: async uri => ({ uri, width: 1080, height: 1920 }) }, '../camera/modes': load('camera/modes.ts'), 'expo-file-system/legacy': native, 'react-native': { Image: {} }, 'expo-video': {}, '../core/composition': load('core/composition.ts'), '../core/media': load('core/media.ts'), '../collage/templates': load('collage/templates.ts'), '../collage/draft': load('collage/draft.ts') };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name => { if (!(name in deps)) throw new Error(name); return deps[name]; }, module, module.exports);
  const draftModule={exports:{}};
  const draftCode=ts.transpileModule(await fs.readFile(path.join(__dirname,'../storage/layoutDraft.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${draftCode}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},draftModule,draftModule.exports);
  const source = `file://${dir}/camera.jpg`;
  await fs.writeFile(uri(source), 'camera-file-fixture');
  return { ...module.exports, ...draftModule.exports, native, dir, source, asset: { id: 'photo', kind: 'photo', uri: source, width: 1080, height: 1920 } };
}

test('capture copies source, persists composition and recovers the latest session', async t => {
  const f = await fixture(t);
  const id = await f.persistCapture(f.asset);
  const session = await f.readCapture(id);
  assert.equal(await f.latestCapture(), id);
  assert.equal(session.composition.background.asset.width, 1080);
  assert.notEqual(session.composition.background.asset.uri, f.source);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
  // Session survives loss of the original camera cache file.
  await fs.unlink(new URL(f.source));
  assert.equal((await f.readCapture(id)).id, id);
});

test('zero-byte copies never create a recoverable session', async t => {
  const f = await fixture(t, true);
  await assert.rejects(() => f.persistCapture(f.asset), /Medya kaydedilemedi/);
  assert.equal(await f.latestCapture(), null);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
});

test('invalid media and traversal ids are rejected without reading outside storage', async t => {
  const f = await fixture(t);
  await assert.rejects(() => f.persistCapture({ ...f.asset, width: 0 }));
  await assert.rejects(() => f.readCapture('../camera.jpg'), /Geçersiz/);
  assert.equal(await f.latestCapture(), null);
});

test('missing saved media is reported and never advertised as a recoverable capture', async t => {
  const f = await fixture(t);
  const id = await f.persistCapture(f.asset);
  const session = await f.readCapture(id);
  await fs.unlink(new URL(session.composition.background.asset.uri));
  await assert.rejects(() => f.readCapture(id), /bulunamadı/);
  assert.equal(await f.latestCapture(), null);
});

test('collage persists all sources in order and restores placement edits without touching camera sessions', async t => {
  const f = await fixture(t);
  const cameraId = await f.persistCapture(f.asset);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  const session = await f.readCapture(id);
  assert.equal(session.composition.background.kind, 'collage');
  assert.deepEqual(session.composition.background.cells.map(cell => cell.photo.id), ['photo','second']);
  const next = { ...session.composition, revision: 1, background: { ...session.composition.background, cells: session.composition.background.cells.map(cell => ({ ...cell, transform: { ...cell.transform, scale: 2 } })) } };
  await f.saveCaptureComposition(id, next);
  assert.equal((await f.readCapture(id)).composition.background.cells[0].transform.scale, 2);
  assert.equal((await f.readCapture(cameraId)).composition.background.kind, 'single');
  assert.equal(await f.latestCapture(), id);
  assert.equal(await fs.readFile(new URL(f.source), 'utf8'), 'camera-file-fixture');
});
test('corrupt edit metadata falls back to the preserved original collage manifest', async t => {
  const f = await fixture(t);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  await fs.writeFile(path.join(f.dir, 'duyona-stories-v1/captures', id, 'edits.json'), '{interrupted');
  assert.equal((await f.readCapture(id)).composition.revision, 0);
});
test('collage updates reject stale revisions and swapping stored sources', async t => {
  const f = await fixture(t);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }]);
  const { composition } = await f.readCapture(id);
  await assert.rejects(() => f.saveCaptureComposition(id, composition), /sürümü/);
  const changed = { ...composition, revision: 1, background: { ...composition.background, cells: composition.background.cells.map(cell => ({ ...cell, photo: { ...cell.photo, uri: 'file:///outside.jpg' } })) } };
  await assert.rejects(() => f.saveCaptureComposition(id, changed), /medya/);
});

test('all overlay metadata survives disk reload; GIF references must belong to this session and exist', async t => {
  const f = await fixture(t), id = await f.persistCapture(f.asset);
  const initial = (await f.readCapture(id)).composition;
  const tools = load('editor/tools.ts');
  const title = { ...tools.newText(), text: 'Persisted', fontId: 'handwritten' };
  const link = tools.newSticker({ kind: 'link', url: 'https://duyona.com/', label: 'Duyona' });
  const gif = tools.newSticker({ kind: 'gif', providerId: 'giphy:qa', localUri: 'file:///other-session/stickers/a.gif', durationMs: 190 });
  await assert.rejects(() => f.saveCaptureComposition(id, { ...initial, revision: 1, layers: [gif] }), /ait değil/);
  const owned = `file://${f.dir}/duyona-stories-v1/captures/${id}/stickers/a.gif`;
  const layer = { ...gif, content: { ...gif.content, localUri: owned } };
  await assert.rejects(() => f.saveCaptureComposition(id, { ...initial, revision: 1, layers: [layer] }), /bulunamadı/);
  await fs.mkdir(new URL('./', owned), { recursive: true }); await fs.writeFile(new URL(owned), 'native-download-fixture');
  const layers = [title, link, layer, { id: 'ink', kind: 'stroke', tool: 'brush', color: '#B55239', width: .02, points: [{ x:.1,y:.7 }, { x:.8,y:.7 }] }];
  await f.saveCaptureComposition(id, { ...initial, revision: 1, layers });
  assert.deepEqual((await f.readCapture(id)).composition.layers, layers);
  await f.saveCaptureComposition(id, { ...initial, revision: 2, layers: [] });
  assert.equal((await fs.stat(new URL(owned))).isFile(), true, 'undo/deletion retains GIF for redo');
});


test('iOS container relocation recovers original media and edits without rewriting originals', async t => {
  const f = await fixture(t), id = await f.persistCapture(f.asset);
  const original = (await f.readCapture(id)).composition;
  await f.saveCaptureComposition(id, { ...original, revision: 1, background: { ...original.background, transform: { ...original.background.transform, scale: 1.5 } } });
  const root = path.join(f.dir, 'duyona-stories-v1/captures', id);
  for (const name of ['session.json', 'edits.json']) {
    const file = path.join(root, name);
    await fs.writeFile(file, (await fs.readFile(file, 'utf8')).replaceAll(`file://${f.dir}/`, 'file:///var/mobile/Containers/Data/Application/OLD/Documents/'));
  }
  const oldManifest = await fs.readFile(path.join(root, 'session.json'), 'utf8');
  const restored = (await f.readCapture(id)).composition;
  assert.equal(restored.background.asset.uri, original.background.asset.uri);
  assert.equal(restored.background.transform.scale, 1.5);
  assert.equal(restored.revision, 1);
  await f.saveCaptureComposition(id, { ...restored, revision: 2 });
  assert.equal(await fs.readFile(path.join(root, 'session.json'), 'utf8'), oldManifest);
  assert.equal(await fs.readFile(new URL(original.background.asset.uri), 'utf8'), 'camera-file-fixture');
  assert.throws(() => f.rebaseSessionComposition({ ...original, background: { ...original.background, asset: { ...original.background.asset, uri: `file:///old/duyona-stories-v1/captures/${id}/../outside.jpg` } } }), /Geçersiz/);
});


test('camera Layout copies sources durably, serializes edits and retains photos across template counts', async t=>{
 const f=await fixture(t),{chooseLayout,finishLayout}=load('collage/draft.ts');
 await f.updateLayoutDraft(d=>chooseLayout(d,'grid-6'));
 await Promise.all(Array.from({length:6},(_,i)=>f.addLayoutPhoto(i,f.asset)));
 let draft=await f.readLayoutDraft();assert.equal(draft.slots.filter(Boolean).length,6);
 assert.ok(draft.slots.every(s=>s.photo.uri!==f.source));
 assert.equal(new Set(draft.slots.map(s=>s.photo.id)).size,6);
 await f.updateLayoutDraft(d=>chooseLayout(d,'grid-2'));assert.equal((await f.readLayoutDraft()).slots.filter(Boolean).length,6);
 await f.updateLayoutDraft(d=>chooseLayout(d,'split-6'));
 await f.updateLayoutDraft(d=>({...d,slots:d.slots.map((s,i)=>i===2?{...s,transform:{x:.4,y:.6,scale:1.8,rotation:.2}}:s)}));
 draft=await f.readLayoutDraft();const layout=finishLayout(draft);
 const id=await f.persistCollage(layout.cells.map(c=>c.photo),layout);const saved=await f.readCapture(id);
 assert.equal(saved.composition.background.templateId,'split-6');assert.deepEqual(saved.composition.background.cells[2].transform,layout.cells[2].transform);
 await f.updateLayoutDraft(d=>({...d,slots:d.slots.map((s,i)=>i===2?null:s)}));
 assert.equal(await fs.readFile(new URL(draft.slots[2].photo.uri),'utf8'),'camera-file-fixture');
 assert.equal(await fs.readFile(new URL(f.source),'utf8'),'camera-file-fixture');
});
test('failed Layout copy leaves the last durable draft available for retry', async t=>{
 const f=await fixture(t,true);const before=await f.readLayoutDraft();
 await assert.rejects(()=>f.addLayoutPhoto(0,f.asset),/kaydedilemedi/);
 assert.deepEqual(await f.readLayoutDraft(),before);
});

test('draft listing and direct open isolate owners, keep multiple sessions and hide unowned legacy captures', async t => {
 const f=await fixture(t);const a=await f.persistCapture(f.asset,1),b=await f.persistCapture(f.asset,1),c=await f.persistCapture(f.asset,2);await f.persistCapture(f.asset);
 assert.deepEqual(new Set((await f.listCaptureDrafts(1)).map(x=>x.id)),new Set([a,b]));assert.deepEqual((await f.listCaptureDrafts(2)).map(x=>x.id),[c]);
 await assert.rejects(()=>f.readCapture(a,2),/hesap/);const composition=(await f.readCapture(a)).composition;await assert.rejects(()=>f.saveCaptureComposition(a,{...composition,revision:1},2));
});
test('missing-media drafts remain deletable and deleting never changes original media or other owners',async t=>{
 const f=await fixture(t),id=await f.persistCapture(f.asset,1),other=await f.persistCapture(f.asset,2);const session=await f.readCapture(id,1);
 await fs.unlink(new URL(session.composition.background.asset.uri));assert.equal((await f.listCaptureDrafts(1))[0].session,null);
 await assert.rejects(()=>f.removeCaptureDraft(other,1),/hesap/);await f.removeCaptureDraft(id,1);assert.deepEqual(await f.listCaptureDrafts(1),[]);assert.equal((await f.readCapture(other,2)).id,other);assert.equal(await fs.readFile(new URL(f.source),'utf8'),'camera-file-fixture');
});
test('confirmed publication cleans only its revision; newer in-flight edits survive and pending jobs block deletion',async t=>{
 const f=await fixture(t),id=await f.persistCapture(f.asset,1),base=(await f.readCapture(id,1)).composition;
 await f.saveCaptureComposition(id,{...base,revision:1},1);await f.completeCaptureDraft(id,1,0);assert.equal((await f.listCaptureDrafts(1)).length,1);
 const jobs=path.join(f.dir,'duyona-stories-v1/publications');await fs.mkdir(jobs,{recursive:true});await fs.writeFile(path.join(jobs,'1-pending.json'),JSON.stringify({composition:{id},queue:{status:'pending'}}));await assert.rejects(()=>f.removeCaptureDraft(id,1),/devam/);
 await fs.unlink(path.join(jobs,'1-pending.json'));await f.completeCaptureDraft(id,1,1);assert.deepEqual(await f.listCaptureDrafts(1),[]);await assert.rejects(()=>f.readCapture(id,1),/paylaşıldı/);
 await f.saveCaptureComposition(id,{...base,revision:2},1);assert.equal((await f.listCaptureDrafts(1))[0].session.composition.revision,2);
});
test('receipt recovery hides a published draft after interrupted cleanup and layout scratch files are account scoped',async t=>{
 const f=await fixture(t),id=await f.persistCapture(f.asset,1),composition=(await f.readCapture(id,1)).composition;
 const jobs=path.join(f.dir,'duyona-stories-v1/publications');await fs.mkdir(jobs,{recursive:true});await fs.writeFile(path.join(jobs,'1-done.json'),JSON.stringify({ownerId:1,composition,story:{id:42}}));assert.deepEqual(await f.listCaptureDrafts(1),[]);
 await f.addLayoutPhoto(0,f.asset,1);assert.ok((await f.readLayoutDraft(1)).slots[0]);assert.equal((await f.readLayoutDraft(2)).slots[0],null);
});
test('storage-full error retains the last durable edit and never removes source media',async t=>{
 const f=await fixture(t),id=await f.persistCapture(f.asset,1),composition=(await f.readCapture(id,1)).composition;
 const original=f.native.writeAsStringAsync;f.native.writeAsStringAsync=async()=>{throw Error('ENOSPC');};await assert.rejects(()=>f.saveCaptureComposition(id,{...composition,revision:1},1),/ENOSPC/);f.native.writeAsStringAsync=original;
 assert.equal((await f.readCapture(id,1)).composition.revision,0);f.native.getFreeDiskStorageAsync=async()=>0;await assert.rejects(()=>f.persistCapture(f.asset,1),/depolama/);assert.equal(await fs.readFile(new URL(f.source),'utf8'),'camera-file-fixture');
});

test('music is durable, rebases with the session, and foreign/missing audio cannot be saved', async t => {
  const f = await fixture(t), id = await f.persistCapture(f.asset, 12), c = (await f.readCapture(id,12)).composition;
  const dir = `${f.native.documentDirectory}duyona-stories-v1/captures/${id}/audio/`;
  await f.native.makeDirectoryAsync(dir);
  const uri = `${dir}audio-fixture.wav`;
  await f.native.writeAsStringAsync(uri, 'audio-fixture');
  const music = {track:{id:'audio-fixture',uri,title:'My original',artist:'Owner',durationMs:6000,waveform:Array(80).fill(.4)},startMs:1000,endMs:5000,volume:.5,rights:{basis:'owner',confirmedAt:1,version:1}};
  await f.saveCaptureComposition(id,{...c,revision:1,music,originalVolume:.25},12);
  const recovered=await f.readCapture(id,12);assert.deepEqual(recovered.composition.music,music);assert.equal(recovered.composition.originalVolume,.25);
  const relocated={...recovered.composition,music:{...music,track:{...music.track,uri:`file:///old/container/duyona-stories-v1/captures/${id}/audio/audio-fixture.wav`}}};
  assert.equal(f.rebaseSessionComposition(relocated).music.track.uri,uri);
  await assert.rejects(()=>f.saveCaptureComposition(id,{...recovered.composition,revision:2,music:{...music,track:{...music.track,uri:f.source}}},12),/bu taslağa ait/);
  await assert.rejects(()=>f.readCapture(id,99),/bu hesapta/);
  await fs.unlink(new URL(uri));await assert.rejects(()=>f.readCapture(id,12),/müzik dosyası/);
  assert.equal(await fs.readFile(new URL(f.source),'utf8'),'camera-file-fixture');
});

test('camera transforms journal raw source first and atomically commit a recoverable processed draft',async t=>{
 const f=await fixture(t),rawUri=`file://${f.dir}/raw.mov`,processedUri=`file://${f.dir}/processed.mp4`;
 await f.native.writeAsStringAsync(rawUri,'original-recording');await f.native.writeAsStringAsync(processedUri,'processed-recording');
 const asset={id:'raw-video',kind:'video',uri:rawUri,width:1080,height:1920,durationMs:2000,hasAudio:true};
 const session=await f.beginCameraProcessing(asset,{mode:'boomerang',speed:1},12);
 assert.equal((await f.readCapture(session.id,12)).cameraProcessing.mode,'boomerang');
 const original=(await f.readCapture(session.id,12)).composition.background.asset.uri;
 assert.equal(await f.native.readAsStringAsync(original),'original-recording');
 await assert.rejects(()=>f.saveCaptureComposition(session.id,{...session.composition,revision:1},12),/işlenmesini/);
 await assert.rejects(()=>f.completeCameraProcessing(session.id,{...asset,uri:processedUri},99),/bu hesapta/);
 await f.completeCameraProcessing(session.id,{...asset,uri:processedUri,durationMs:3933,hasAudio:false},12);
 const done=await f.readCapture(session.id,12);assert.equal(done.cameraProcessing,null);assert.equal(done.composition.background.asset.durationMs,3933);assert.equal(done.composition.background.muted,true);
 assert.equal(await f.native.readAsStringAsync(done.composition.background.asset.uri),'processed-recording');assert.equal(await f.native.readAsStringAsync(original),'original-recording');
 await assert.rejects(()=>f.completeCameraProcessing(session.id,{...asset,uri:processedUri},12),/artık işlenemez/);
});
test('interrupted camera processing keeps the raw manifest and survives missing/failed processed copies',async t=>{
 const f=await fixture(t),rawUri=`file://${f.dir}/raw.mov`;await f.native.writeAsStringAsync(rawUri,'raw');
 const asset={id:'raw-video',kind:'video',uri:rawUri,width:1080,height:1920,durationMs:2000,hasAudio:true};
 const session=await f.beginCameraProcessing(asset,{mode:'video',speed:.5},12);
 await assert.rejects(()=>f.completeCameraProcessing(session.id,{...asset,uri:'file:///missing-processed.mp4'},12));
 const retry=await f.readCapture(session.id,12);assert.equal(retry.cameraProcessing.speed,.5);assert.equal(await f.native.readAsStringAsync(retry.composition.background.asset.uri),'raw');
 assert.ok((await f.listCaptureDrafts(12)).some(d=>d.id===session.id));
});

test('media-free drafts persist editable templates and gradients with the normal JPEG and MP4 plans', async t => {
  const f = await fixture(t);
  const id = await f.persistCreateDraft(12);
  const { composition } = await f.readCapture(id, 12);
  await assert.rejects(f.readCapture(id, 13), /bu hesapta/);
  const { CREATE_BACKGROUNDS, CREATE_TEMPLATES, createTemplateText } = load('create/presets.ts');
  const { createEditorHistory, editHistory } = load('editor/history.ts');
  const { exportPlan } = load('export/plan.ts');
  let history = editHistory(createEditorHistory(composition), { type: 'color-background', background: CREATE_BACKGROUNDS[3].value });
  const layer = createTemplateText(CREATE_TEMPLATES[2]);
  history = editHistory(history, { type: 'put-layer', layer });
  await f.saveCaptureComposition(id, history.present, 12);
  const restored = (await f.readCapture(id, 12)).composition;
  assert.deepEqual(restored.background.colors, ['#492252', '#993F43']);
  assert.equal(restored.layers[0].id, layer.id);
  assert.equal(exportPlan(restored).mime, 'image/jpeg');
  const animated = editHistory(history, { type: 'put-layer', layer: { ...layer, animation: { enter: 'fade', exit: 'none', startMs: 0 } } }).present;
  const video = exportPlan(animated);
  assert.equal(video.mime, 'video/mp4');
  assert.equal(video.sourceUri, null);
  assert.equal(video.parts[0].snapshot.background, true);
  assert.equal(video.parts[1].snapshot.layers[0].id, layer.id);
});

test('creative templates place eight distinct photos and keep grid, layer order and export in the same draft', async t => {
  const f = await fixture(t);
  const id = await f.persistCollage([f.asset, { ...f.asset, id: 'second' }], undefined, 12);
  const { composition } = await f.readCapture(id, 12);
  const { photoLayer } = load('collage/creative/model.ts');
  const { createEditorHistory, editHistory } = load('editor/history.ts');
  const { exportPlan } = load('export/plan.ts');
  const layers = [];
  for (let i = 0; i < 8; i++) {
    layers.push(photoLayer(await f.persistCollagePhoto(id, f.asset, 12), `free-${i}`));
  }
  let history = editHistory(createEditorHistory(composition), { type: 'add-layers', layers });
  history = editHistory(history, { type: 'creative-template', templateId: 'moodboard' });
  history = editHistory(history, { type: 'reorder-layer', id: layers[0].id, direction: 'front' });
  await f.saveCaptureComposition(id, history.present, 12);
  const restored = (await f.readCapture(id, 12)).composition;
  assert.deepEqual(restored.background, composition.background);
  assert.equal(new Set(restored.layers.filter(l => l.kind === 'sticker').map(l => `${l.transform.x},${l.transform.y}`)).size, 8);
  assert.equal(restored.layers.at(-1).id, layers[0].id);
  assert.equal(restored.layers.some(layer => layer.kind === 'text' && layer.id.startsWith('collage-title-')), false);
  assert.deepEqual(exportPlan(restored).parts[0].snapshot.layers, restored.layers);
});
