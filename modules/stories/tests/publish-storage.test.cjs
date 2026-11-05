/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { load } = require('./runtime.cjs');
const core = load('core/composition.ts');
function fixture() {
  const files = new Map(), deleted=[], native = {documentDirectory:'file:///new-container/Documents/',makeDirectoryAsync:async()=>{},getInfoAsync:async uri=>({exists:files.has(uri)||[...files.keys()].some(key=>key.startsWith(uri))}),readDirectoryAsync:async uri=>[...files.keys()].filter(key=>key.startsWith(uri)).map(key=>key.slice(uri.length)),readAsStringAsync:async uri=>files.get(uri),writeAsStringAsync:async(uri,value)=>{files.set(uri,value);},deleteAsync:async uri=>{deleted.push(uri);files.delete(uri);}};
  const deps={'expo-file-system/legacy':native,'../core/composition':core};const m={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../publish/storage.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name],m,m.exports);
  const scene=core.createComposition('scene-1',{kind:'single',asset:{id:'asset',uri:'file:///new-container/source.jpg',kind:'photo',width:1080,height:1920},muted:true,transform:core.centeredTransform()});
  return {...m.exports,files,deleted,scene};
}
test('concurrent starts and restarts retain one identity; accounts/audiences/revisions stay separate',async()=>{
  const f=fixture();const [a,b]=await Promise.all([f.getJob(1,f.scene,'public'),f.getJob(1,f.scene,'public')]);assert.equal(a.id,b.id);assert.equal(f.files.size,1);
  assert.equal((await f.getJob(1,f.scene,'public')).id,a.id);
  assert.notEqual((await f.getJob(2,f.scene,'public')).id,a.id);
  assert.notEqual((await f.getJob(1,f.scene,'close_friends')).id,a.id);
  assert.notEqual((await f.getJob(1,{...f.scene,revision:1},'public')).id,a.id);
});
test('corrupt or foreign durable job fails closed instead of creating a fresh publication',async()=>{
  const f=fixture();await f.getJob(1,f.scene,'public');const key=[...f.files.keys()][0];f.files.set(key,'{broken');await assert.rejects(f.getJob(1,f.scene,'public'));
  assert.equal(f.files.get(key),'{broken');f.files.set(key,JSON.stringify({version:1,ownerId:9}));await assert.rejects(f.getJob(1,f.scene,'public'),/doğrulanamadı/);
});
test('resume adopts capture-store rebased URIs and export rebasing rejects external paths',async()=>{
  const f=fixture();const job=structuredClone(await f.getJob(1,f.scene,'public'));job.composition.background.asset.uri='file:///old-container/source.jpg';await f.saveJob(job);
  assert.equal((await f.getJob(1,f.scene,'public')).composition.background.asset.uri,'file:///new-container/source.jpg');
  assert.equal(f.localExportUri('file:///old/Documents/duyona-stories-v1/exports/ABCD-0123.cover.jpg'),'file:///new-container/Documents/duyona-stories-v1/exports/ABCD-0123.cover.jpg');
  assert.throws(()=>f.localExportUri('https://example.test/video.mp4'));
  assert.throws(()=>f.localExportUri('file:///private/other.mp4'));
});

test('cold queue recovery is account scoped and excludes completed and old editor jobs',async()=>{
  const f=fixture();const queued=await f.getJob(1,f.scene,'public');queued.queue={width:360,height:640,status:'pending'};await f.saveJob(queued);
  const old=await f.getJob(1,{...f.scene,revision:1},'public');
  const done=await f.getJob(1,{...f.scene,revision:2},'public');done.queue=queued.queue;done.story={id:'42'};await f.saveJob(done);
  const foreign=await f.getJob(2,f.scene,'public');foreign.queue=queued.queue;await f.saveJob(foreign);
  assert.deepEqual((await f.queuedJobs(1)).map(j=>j.id),[queued.id]);
  assert.deepEqual((await f.queuedJobs(2)).map(j=>j.id),[foreign.id]);assert.notEqual(old.id,queued.id);
});
test('corrupt queue dimensions fail without mutating or inventing a new request',async()=>{
  const f=fixture(), job=await f.getJob(1,f.scene,'public');job.queue={width:0,height:640,status:'pending'};await f.saveJob(job);
  await assert.rejects(f.queuedJobs(1),/okunamadı/);assert.equal(f.files.size,1);
});

test('cancelled publication tombstones survive restart and never create a fresh request identity',async()=>{
 const f=fixture(),job=await f.getJob(1,f.scene,'public');job.queue={width:360,height:640,status:'cancelled'};await f.saveJob(job);
 assert.deepEqual(await f.queuedJobs(1),[]);await assert.rejects(f.getJob(1,f.scene,'public'),/iptal/);assert.equal(f.files.size,1);
});
test('retry metadata persists and invalid timers fail closed',async()=>{
 const f=fixture(),job=await f.getJob(1,f.scene,'public');job.queue={width:360,height:640,status:'pending',attempts:3,nextAttemptAt:12345,createdAt:100};await f.saveJob(job);assert.equal((await f.queuedJobs(1))[0].queue.attempts,3);
 job.queue.nextAttemptAt=-1;await f.saveJob(job);await assert.rejects(f.queuedJobs(1),/tekrar bilgisi/);
});
test('cleanup deletes only owned confirmed exports, retaining source and files referenced by failed jobs',async()=>{
 const f=fixture(),job=await f.getJob(1,f.scene,'public');job.file={uri:'file:///old/Documents/duyona-stories-v1/exports/abcd.jpg',coverUri:'file:///old/Documents/duyona-stories-v1/exports/abcd.cover.jpg'};
 await f.cleanupPublishedExport(job);assert.equal(f.deleted.length,0);
 job.story={id:'42'};await f.saveJob(job);
 const other=await f.getJob(2,f.scene,'public');other.file={uri:job.file.uri};other.queue={width:360,height:640,status:'error'};await f.saveJob(other);
 await f.cleanupPublishedExport(job);assert.deepEqual(f.deleted,['file:///new-container/Documents/duyona-stories-v1/exports/abcd.cover.jpg']);
 assert.ok(f.files.has([...f.files.keys()].find(k=>k.endsWith('1-scene-1-0-public.json'))));
 job.file.uri='file:///private/user-source.jpg';await assert.rejects(f.cleanupPublishedExport(job),/doğrulanamadı/);assert.equal(f.deleted.length,1);
});
