/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function fixture({old=false,fail=false,badDuration=false,boomerang=false}={}){
 const deleted=[],events=[];let pending=true,plan,listener,removed=0;
 const asset={id:'raw',kind:'video',uri:'file:///raw.mov',width:1080,height:1920,durationMs:1000,hasAudio:true};
 const session=()=>({id:'draft',ownerId:12,cameraProcessing:pending?{mode:boomerang?'boomerang':'video',speed:boomerang?1:.5}:null,composition:{background:{kind:'single',asset}}});
 const native={cameraEffectsVersion:old?undefined:1,addListener:(_,callback)=>{listener=callback;return{remove:()=>removed++};},exportAsync:async json=>{events.push('encode');plan=JSON.parse(json);listener?.({jobId:'other',fraction:.7});listener?.({jobId:plan.jobId,fraction:.5});if(fail)throw Error('native failed');return{uri:'file:///processed.mp4',coverUri:'file:///cover.jpg',mime:'video/mp4',width:1080,height:1920,durationMs:badDuration?100:boomerang?58/30*1000:2000,bytes:4000,frameRate:30,hasAudio:!boomerang};}};
 const deps={'expo-file-system/legacy':{deleteAsync:async uri=>deleted.push(uri)},'../core/composition':load('core/composition.ts'),'../export/native':{exportNative:()=>native},'../export/plan':load('export/plan.ts'),'./modes':load('camera/modes.ts'),'../storage/captures':{beginCameraProcessing:async()=>{events.push('raw-durable');return session();},readCapture:async(id,owner)=>{if(owner!==12)throw Error('owner mismatch');return session();},completeCameraProcessing:async()=>{events.push('commit');pending=false;}}};
 const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../camera/processing.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name],module,module.exports);
 return{...module.exports,asset,session,events,deleted,get plan(){return plan;},get pending(){return pending;},get removed(){return removed;}};
}
test('real processing plan reuses native export, journals raw media before encoding and commits before cleanup',async()=>{
 const f=fixture();let recovery;const id=await f.processCameraCapture(f.asset,{mode:'video',speed:.5},12,undefined,value=>{recovery=value;});
 assert.equal(id,'draft');assert.equal(recovery,'draft');assert.deepEqual(f.events,['raw-durable','encode','commit']);assert.equal(f.plan.cameraEffect.speed,.5);assert.equal(f.plan.sourceUri,'file:///raw.mov');assert.deepEqual(f.plan.layers,[]);assert.equal(f.pending,false);assert.deepEqual(f.deleted,['file:///processed.mp4','file:///cover.jpg']);
});
test('native failure, missing support or invalid output never commits/deletes the raw recovery draft',async()=>{
 for(const flags of [{old:true},{fail:true},{badDuration:true}]){const f=fixture(flags);await assert.rejects(()=>f.processCameraCapture(f.asset,{mode:'video',speed:.5},12));assert.equal(f.pending,true);assert.ok(!f.events.includes('commit'));assert.ok(!f.deleted.includes('file:///raw.mov'));}
});
test('opening an interrupted draft resumes only once and completed drafts bypass processing',async()=>{
 const f=fixture(),s=f.session();const a=f.resumeCameraProcessing(s,12),b=f.resumeCameraProcessing(s,12);assert.equal(a,b);await a;assert.equal(f.events.filter(v=>v==='encode').length,1);
 await f.resumeCameraProcessing(f.session(),12);assert.equal(f.events.filter(v=>v==='encode').length,1);
 await assert.rejects(()=>fixture().resumeCameraProcessing(s,99),/owner/);
});

test('Boomerang produces a muted forward/reverse output and forwards only its own progress',async()=>{
 const f=fixture({boomerang:true}),progress=[];
 await f.processCameraCapture(f.asset,{mode:'boomerang',speed:1},12,undefined,undefined,p=>progress.push(p));
 assert.equal(f.plan.muted,true);assert.equal(f.plan.cameraEffect.mode,'boomerang');
 assert.deepEqual(progress,[.5]);assert.equal(f.removed,1);assert.equal(f.pending,false);
 const failure=fixture({fail:true});await assert.rejects(()=>failure.processCameraCapture(failure.asset,{mode:'video',speed:.5},12));assert.equal(failure.removed,1);
});
