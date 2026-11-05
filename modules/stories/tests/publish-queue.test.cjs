const test=require('node:test'), assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {createPublicationQueue}=load('publish/queue.ts');
const {createComposition,centeredTransform}=load('core/composition.ts');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const size={width:360,height:640};
function scene(id='scene') {return createComposition(id,{kind:'single',asset:{id:'photo',kind:'photo',uri:'file:///photo.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false});}
function job(id='one',ownerId=1){return {version:1,id,ownerId,audience:'public',composition:scene(id)};}
function fixture() {
 const stored=new Map(), calls=[], receipts=new Map();let hooks={}, owner=1;
 const io={
  capabilities:async()=>({ownerId:owner,audiences:['public'],maxBytes:30000000,video:true}),
  receipt:async j=>{calls.push(['receipt',j.id]);return receipts.get(j.id)||null;},
  uploaded:async()=>null,
  render:async c=>({uri:'file:///export.jpg',mime:'image/jpeg',width:1080,height:1920,bytes:100,compositionId:c.id,revision:c.revision,durationMs:null}),
  upload:async j=>{calls.push(['upload',j.id]);return 7;},
  publish:async j=>{calls.push(['publish',j.id]);const story={id:'42',authorId:String(j.ownerId)};receipts.set(j.id,story);return story;},
  save:async()=>{},
 };
 const queue=createPublicationQueue({io:signal=>({...io,...(hooks.io?.(signal)||{})}),save:async j=>{await hooks.save?.(j);stored.set(j.id,structuredClone(j));},schedule:()=>0,clear:()=>{},error:e=>e.message,published:(id,confirmed)=>{calls.push(['refresh',id]);hooks.published?.(id,confirmed);}});
 queue.setOwner(1);queue.setForeground(true);
 return{queue,stored,calls,receipts,io,setHooks:value=>{hooks=value;},setOwner:value=>{owner=value;queue.setOwner(value);}};
}
test('unsubscribing editor leaves upload running; success briefly confirms publication and refreshes feed',async()=>{
 const f=fixture();let complete;f.setHooks({io:()=>({upload:()=>new Promise(resolve=>{complete=resolve;})}),published:()=>{throw Error('feed offline');}});
 const unsub=f.queue.subscribe(()=>{});await f.queue.enqueue(job(),size);await tick();unsub();
 assert.equal(f.queue.getSnapshot()[0].phase,'working');complete(7);await tick();
 assert.equal(f.queue.getSnapshot()[0].phase,'published');assert.ok(f.stored.get('one').story);assert.equal(f.stored.get('one').queue,undefined);assert.equal(f.calls.filter(c=>c[0]==='publish').length,1);
});
test('no work starts before intent is durable; queue serializes jobs and coalesces repeated taps',async()=>{
 const f=fixture();let release,finish;f.setHooks({save:j=>j.id==='one'&&!j.file?new Promise(resolve=>{release=resolve;}):undefined,io:()=>({upload:()=>new Promise(resolve=>{finish=resolve;})})});
 const pending=f.queue.enqueue(job(),size);await tick();assert.equal(f.calls.length,0);release();await pending;await tick();
 await f.queue.enqueue(job(),size);await f.queue.enqueue(job('two'),size);await tick();
 assert.equal(f.queue.getSnapshot().filter(e=>e.phase==='working').length,1);assert.equal(f.calls.filter(c=>c[0]==='receipt').length,1);
 f.setHooks({});finish(7);await tick();await tick();assert.equal(f.calls.filter(c=>c[0]==='publish').length,2);
});
test('lost POST response retries the existing receipt without another upload or publication',async()=>{
 const f=fixture();f.setHooks({io:()=>({publish:async j=>{await f.io.publish(j);throw Error('response lost');}})});
 await f.queue.enqueue(job(),size);await tick();assert.equal(f.queue.getSnapshot()[0].phase,'error');assert.equal(f.stored.get('one').queue.status,'error');
 f.setHooks({});f.queue.retry('one');await tick();assert.equal(f.queue.getSnapshot()[0].phase,'published');
 assert.equal(f.calls.filter(c=>c[0]==='publish').length,1);assert.equal(f.calls.filter(c=>c[0]==='upload').length,1);
});
test('OS background pauses and foreground resumes same key; changing account prevents old-owner writes',async()=>{
 const f=fixture();f.setHooks({io:signal=>({upload:()=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))})});
 await f.queue.enqueue(job(),size);await tick();f.queue.setForeground(false);await tick();assert.equal(f.queue.getSnapshot()[0].phase,'paused');
 assert.equal(f.calls.filter(c=>c[0]==='publish').length,0);
 f.setOwner(2);f.setHooks({});f.queue.setForeground(true);await tick();assert.deepEqual(f.queue.getSnapshot(),[]);assert.equal(f.calls.filter(c=>c[0]==='publish').length,0);
 f.setOwner(1);await tick();assert.equal(f.calls.filter(c=>c[0]==='publish').length,1);
});
test('cold recovery only resumes queued jobs for the current account; failed jobs wait for a retry',async()=>{
 const f=fixture(), pending={...job(),queue:{...size,status:'pending'}}, failed={...job('failed'),queue:{...size,status:'error',message:'offline'}};
 f.queue.restore([pending,failed,{...job('foreign',2),queue:{...size,status:'pending'}},job('old-editor')],1);await tick();
 assert.equal(f.calls.filter(c=>c[0]==='publish').length,1);assert.deepEqual(f.queue.getSnapshot().filter(e=>e.phase!=='published').map(e=>e.job.id),['failed']);
 f.queue.retry('failed');await tick();assert.equal(f.calls.filter(c=>c[0]==='publish').length,2);
});
test('disk failure before enqueue does not start upload or leave a pending indicator',async()=>{
 const f=fixture();f.setHooks({save:async()=>{throw Error('disk full');}});await assert.rejects(f.queue.enqueue(job(),size),/disk full/);assert.deepEqual(f.calls,[]);assert.deepEqual(f.queue.getSnapshot(),[]);
});

test('draft cleanup receives only a durable confirmed publication and its exact revision',async()=>{
 const f=fixture(),confirmed=[];f.setHooks({published:(ownerId,value)=>confirmed.push({ownerId,value})});
 const initial=job();initial.composition={...initial.composition,revision:7};await f.queue.enqueue(initial,size);await tick();
 assert.equal(confirmed.length,1);assert.equal(confirmed[0].ownerId,1);assert.equal(confirmed[0].value.composition.revision,7);assert.equal(confirmed[0].value.story.id,'42');assert.ok(f.stored.get(initial.id).story);
 const g=fixture();g.setHooks({io:()=>({publish:async()=>{throw Error('network');}}),published:()=>assert.fail('Failed upload cannot clean a draft')});await g.queue.enqueue(job('failure'),size);await tick();assert.equal(g.queue.getSnapshot()[0].phase,'error');
});
