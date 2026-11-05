const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {cameraModes,swipeMode,captureLimit,validateRecipe,parseCameraCapabilities,createCameraCountdown}=load('camera/modes.ts');
test('native capabilities gate only real Boomerang/speed support; basic modes stay available',()=>{
 assert.deepEqual(cameraModes(false),['normal','hands-free','timer']);assert.ok(!cameraModes(false).includes('boomerang'));
 assert.ok(parseCameraCapabilities({version:1,boomerang:true,speeds:[.5,1,2],fps:30}));
 for(const value of [null,{}, {version:1,boomerang:true,speeds:[1],fps:30},{version:2,boomerang:true,speeds:[.5,1,2],fps:30},{version:1,boomerang:true,speeds:[.5,1,2],fps:60}])assert.equal(parseCameraCapabilities(value),null);
});
test('horizontal mode swipe clamps at ends and ignores vertical, short or diagonal gestures',()=>{
 const modes=cameraModes(true);assert.equal(swipeMode('normal',-60,3,modes),'boomerang');assert.equal(swipeMode('boomerang',60,3,modes),'normal');
 assert.equal(swipeMode('normal',60,3,modes),'normal');assert.equal(swipeMode('timer',-60,3,modes),'timer');
 for(const [dx,dy] of [[20,0],[60,70],[40,100]])assert.equal(swipeMode('normal',dx,dy,modes),'normal');
 assert.equal(swipeMode('normal',-60,0,cameraModes(false)),'hands-free');
});
test('source recording limits keep slow motion under 60 s and Boomerang small and silent by recipe',()=>{
 assert.equal(captureLimit('normal',.5),30);assert.equal(captureLimit('hands-free',2),60);assert.equal(captureLimit('boomerang',1),2);
 for(const speed of [.5,1,2])validateRecipe({mode:'video',speed});validateRecipe({mode:'boomerang',speed:1});
 for(const recipe of [{mode:'boomerang',speed:2},{mode:'video',speed:0},{mode:'unknown',speed:1}])assert.throws(()=>validateRecipe(recipe));
});
function countdown(){let now=0,next=1;const scheduled=new Map(),ticks=[];let fired=0;const control=createCameraCountdown({now:()=>now,schedule:(fn,delay)=>{const id=next++;scheduled.set(id,{fn,at:now+delay});return id;},clear:id=>scheduled.delete(id),onTick:n=>ticks.push(n),onFire:()=>fired++});
 return{control,ticks,get fired(){return fired;},callbacks:()=>[...scheduled.values()].map(v=>v.fn),advance(ms){const end=now+ms;while(true){const item=[...scheduled].sort((a,b)=>a[1].at-b[1].at)[0];if(!item||item[1].at>end)break;now=item[1].at;scheduled.delete(item[0]);item[1].fn();}now=end;},jump(ms){now+=ms;const item=[...scheduled][0];if(item){scheduled.delete(item[0]);item[1].fn();}}};}
test('3/10 second timer captures once at the deadline and duplicate presses cannot arm two photos',()=>{
 for(const seconds of [3,10]){const f=countdown();f.control.start(seconds);f.control.start(seconds);assert.equal(f.ticks[0],seconds);f.advance(seconds*1000-1);assert.equal(f.fired,0);f.advance(1);assert.equal(f.fired,1);assert.equal(f.control.running,false);f.advance(30000);assert.equal(f.fired,1);}
});
test('background/cancel invalidates queued ticks; delayed JS callbacks never extend the deadline',()=>{
 const f=countdown();f.control.start(3);const stale=f.callbacks()[0];f.control.cancel();stale();f.advance(5000);assert.equal(f.fired,0);assert.equal(f.ticks.at(-1),null);
 f.control.start(10);f.jump(12000);assert.equal(f.fired,1);assert.equal(f.control.running,false);
 f.control.start(3);const old=f.callbacks()[0];f.control.cancel();f.control.start(10);old();f.advance(3000);assert.equal(f.fired,1);f.advance(7000);assert.equal(f.fired,2);
});
