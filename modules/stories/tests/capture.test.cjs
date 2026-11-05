const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const { createCaptureController } = load('camera/captureController.ts');
const { pinchZoom } = load('camera/zoom.ts');
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; };
const photo = { id: 'p', kind: 'photo', uri: 'file:///photo.jpg', width: 1080, height: 1920 };
function setup(overrides = {}) {
  const changes=[],saved=[];let stopCount=0,photoCount=0;const pending=deferred();
  const controller=createCaptureController({ photo: async()=>{photoCount++;return pending.promise;}, video:()=>pending.promise,stopVideo:()=>{stopCount++;},save:async()=> 'session',onSaved:id=>saved.push(id),onChange:s=>changes.push(s),...overrides });
  return {controller,pending,changes,saved,get photoCount(){return photoCount;},get stopCount(){return stopCount;}};
}
test('rapid taps are single-flight and navigate only after durable save', async()=>{
  const save=deferred(),s=setup({save:()=>save.promise});
  const first=s.controller.capture('photo');await s.controller.capture('photo');assert.equal(s.photoCount,1);
  s.pending.resolve(photo);await Promise.resolve();await Promise.resolve();assert.deepEqual(s.saved,[]);
  save.resolve('saved');await first;assert.deepEqual(s.saved,['saved']);
});
test('failed save retains media and retries without recapture',async()=>{
  let attempts=0;const s=setup({save:async()=>{if(!attempts++)throw new Error('disk full');return 'recovered';}});
  const run=s.controller.capture('photo');s.pending.resolve(photo);await run;
  assert.equal(s.controller.hasPendingMedia,true);assert.equal(s.controller.status,'error');
  await s.controller.capture('photo');assert.equal(s.photoCount,1);
  await s.controller.retrySave();assert.deepEqual(s.saved,['recovered']);assert.equal(s.controller.hasPendingMedia,false);
});
test('quick release schedules a minimum clip stop and does not capture a photo',async()=>{
  let scheduled,delay;const s=setup({now:()=>10,schedule:(fn,ms)=>{scheduled=fn;delay=ms;return 1;},cancel:()=>{}});
  const run=s.controller.capture('video');s.controller.stop();assert.equal(delay,400);scheduled();assert.equal(s.stopCount,1);
  s.pending.resolve({...photo,kind:'video',durationMs:500,hasAudio:true});await run;assert.equal(s.photoCount,0);
});
test('unmount stops recording, preserves completed media and suppresses navigation',async()=>{
  let stop;const s=setup({schedule:fn=>{stop=fn;return 1;},cancel:()=>{}});const run=s.controller.capture('video');s.controller.dispose();stop();
  s.pending.resolve({...photo,kind:'video',durationMs:500,hasAudio:true});await run;
  assert.equal(s.stopCount,1);assert.deepEqual(s.saved,[]);assert.equal(s.controller.hasPendingMedia,false);
});
test('capture errors release the lock and pinch zoom clamps native values',async()=>{
  const s=setup();const run=s.controller.capture('photo');s.pending.reject(new Error('camera failed'));await run;
  assert.equal(s.controller.status,'error');assert.equal(s.changes.at(-1).error,'camera failed');
  assert.equal(pinchZoom(0,100,50),0);assert.equal(pinchZoom(.5,100,150),.5+50/700);assert.equal(pinchZoom(.5,100,5000),1);
});
test('repeated release/stop/background events stop the native recorder only once before metadata/save finishes',async()=>{
 let scheduled;const s=setup({schedule:fn=>{scheduled=fn;return 0;},cancel:()=>{}});const run=s.controller.capture('video');
 s.controller.stop();s.controller.stop();scheduled();s.controller.stop();assert.equal(s.stopCount,1);
 s.pending.resolve({...photo,kind:'video',durationMs:500,hasAudio:true});await run;assert.deepEqual(s.saved,['session']);
});
