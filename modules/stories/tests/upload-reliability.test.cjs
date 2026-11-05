const test=require('node:test'),assert=require('node:assert/strict');
const{load}=require('./runtime.cjs'),{createPublicationQueue}=load('publish/queue.ts'),{retryDelay,retryable}=load('publish/retry.ts');
const{createComposition,centeredTransform}=load('core/composition.ts'),{publishJob}=load('publish/publisher.ts');
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(initiallyOnline = true){
 const start=Date.now();let now=start,owner=1,fail=null;const timers=[],calls=[],saved=new Map(),receipts=new Map();
 const io={capabilities:async()=>({ownerId:owner,audiences:['public'],maxBytes:30000000,video:true}),receipt:async j=>{calls.push('receipt');if(fail)throw fail;return receipts.get(j.id)||null;},uploaded:async()=>null,render:async c=>({uri:'file:///export.jpg',mime:'image/jpeg',width:1080,height:1920,bytes:1,compositionId:c.id,revision:c.revision,durationMs:null}),upload:async()=>{calls.push('upload');return 1;},publish:async j=>{calls.push('publish');const story={id:'42',authorId:String(j.ownerId)};receipts.set(j.id,story);return story;},save:async()=>{}};
 const q=createPublicationQueue({initiallyOnline,io:()=>io,save:async j=>{saved.set(j.id,structuredClone(j));},error:e=>e.message,published:()=>calls.push('feed'),cleanup:async()=>{calls.push('cleanup');},now:()=>now,random:()=>.5,schedule:(fn,ms)=>{const timer={fn,at:now+ms};timers.push(timer);return timer;},clear:t=>{const i=timers.indexOf(t);if(i>=0)timers.splice(i,1);}});
 q.setOwner(1);q.setForeground(true);
 const job=id=>({version:1,id,ownerId:1,audience:'public',composition:createComposition(id,{kind:'single',asset:{id:'source',kind:'photo',uri:'file:///source.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false})});
 return{start,q,job,io,calls,saved,receipts,timers,setFail:e=>{fail=e;},setOwner:id=>{owner=id;q.setOwner(id);},advance:async ms=>{now+=ms;const ready=timers.filter(t=>t.at<=now);for(const t of ready){timers.splice(timers.indexOf(t),1);t.fn();}await tick();}};
}
test('backoff is exponential, jittered, capped; only transport/temporary server errors retry',()=>{
 assert.equal(retryDelay(1,()=>0),1500);assert.equal(retryDelay(2,()=>1),5000);assert.ok(retryDelay(99,()=>1)<=150000);
 for(const status of [408,429,500,503])assert.ok(retryable({response:{status}}));
 for(const status of [400,401,403,404,409,410,413,422])assert.equal(retryable({response:{status}}),false);
 assert.ok(retryable({isAxiosError:true}));assert.equal(retryable(Error('broken file')),false);
});
test('offline work stays durable, reconnect starts it, transient failures wait before safe retry',async()=>{
 const f=fixture();f.q.setOnline(false);await f.q.enqueue(f.job('offline'),{width:360,height:640});await tick();assert.equal(f.calls.length,0);assert.ok(f.saved.has('offline'));
 f.setFail({isAxiosError:true,message:'offline'});f.q.setOnline(true);await tick();assert.equal(f.q.getSnapshot()[0].phase,'queued');assert.equal(f.saved.get('offline').queue.attempts,1);assert.equal(f.saved.get('offline').queue.nextAttemptAt,f.start+2000);
 f.setFail(null);await f.advance(1999);assert.equal(f.calls.length,1);await f.advance(1);assert.equal(f.q.getSnapshot()[0].phase,'published');assert.equal(f.calls.filter(c=>c==='publish').length,1);assert.ok(f.calls.includes('cleanup'));
});
test('automatic retries stop at six attempts and permanent errors never spin',async()=>{
 const f=fixture();f.setFail({response:{status:503},message:'server'});await f.q.enqueue(f.job('retry'),{width:360,height:640});await tick();for(let i=0;i<7;i++)await f.advance(200000);
 assert.equal(f.q.getSnapshot()[0].phase,'error');assert.equal(f.saved.get('retry').queue.attempts,6);assert.equal(f.calls.filter(c=>c==='receipt').length,6);
 const g=fixture();g.setFail({response:{status:401},message:'login'});await g.q.enqueue(g.job('auth'),{width:360,height:640});await tick();await g.advance(300000);assert.equal(g.calls.length,1);assert.equal(g.q.getSnapshot()[0].phase,'error');
});
test('cold recovery keeps retry deadlines; another account cannot execute that queue',async()=>{
 const f=fixture(),job=f.job('recover');job.queue={width:360,height:640,status:'pending',createdAt:f.start-10000,attempts:2,nextAttemptAt:f.start+10000};f.q.restore([job],1);await tick();assert.equal(f.calls.length,0);
 f.setOwner(2);await f.advance(20000);assert.equal(f.calls.length,0);f.setOwner(1);await tick();assert.equal(f.calls.filter(c=>c==='publish').length,1);
});
test('discard persists a tombstone without deleting media or making an offline API request',async()=>{
 const f=fixture();f.q.setOnline(false);await f.q.enqueue(f.job('cancel'),{width:360,height:640});await f.q.discard('cancel');assert.equal(f.saved.get('cancel').queue.status,'cancelled');assert.deepEqual(f.q.getSnapshot(),[]);assert.equal(f.calls.length,0);f.q.setOnline(true);await tick();assert.equal(f.calls.length,0);
});
test('ambiguous publication must reconcile before discard and known publication is never called cancelled',async()=>{
 const f=fixture(),job=f.job('uncertain');job.publishing=true;job.queue={width:360,height:640,status:'error'};f.q.restore([job],1);f.q.setOnline(false);await f.q.discard('uncertain');assert.equal(f.q.getSnapshot()[0].phase,'error');assert.notEqual(f.saved.get('uncertain')?.queue.status,'cancelled');
 f.receipts.set(job.id,{id:'42',authorId:'1'});f.q.setOnline(true);await f.q.discard('uncertain');assert.equal(f.q.getSnapshot()[0].phase,'published');assert.equal(f.calls.filter(c=>c==='publish').length,0);
});
test('aborting while capability check is pending never reaches render/upload/publish',async()=>{
 const f=fixture(),abort=new AbortController();let resolve;f.io.capabilities=()=>new Promise(r=>{resolve=r;});const promise=publishJob(f.job('switch'),f.io,abort.signal,()=>{});abort.abort();resolve({ownerId:1,audiences:['public']});await assert.rejects(promise);assert.ok(!f.calls.includes('publish'));assert.ok(!f.calls.includes('upload'));
});

test('restored jobs wait for the first confirmed network connection', async () => {
 const f = fixture(false), job = f.job('cold-start');
 job.queue = { width: 360, height: 640, status: 'pending', createdAt: f.start };
 f.q.restore([job], 1);
 await tick();
 assert.deepEqual(f.calls, []);
 f.q.setOnline(true);
 await tick();
 assert.equal(f.calls.filter(call => call === 'publish').length, 1);
});
