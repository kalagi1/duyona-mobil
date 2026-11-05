import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
const source=await readFile(new URL('../modules/stories/camera/cameraSession.js',import.meta.url),'utf8');
const {createStoryCameraSession,cameraClock,STORY_VIDEO_LIMIT_SECONDS}=await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function fixture({mic=async()=>true,photo,autoStop=true,capture}={}) {
  let time=0,next=0,pendingRecord;
  const tasks=new Map(),calls={photos:[],records:[],stops:0,deleted:[],delivered:[]};
  const schedule=(fn,ms,period=0)=>{const id=++next;tasks.set(id,{fn,at:time+ms,period});return id;};
  const camera={takePictureAsync:async options=>{calls.photos.push(options);return photo?photo():{uri:'file:///camera/real-photo.jpg',width:1080,height:1920};},recordAsync:options=>{calls.records.push(options);pendingRecord=deferred();return pendingRecord.promise;},stopRecording:()=>{calls.stops++;if(autoStop)pendingRecord?.resolve({uri:'file:///camera/real-video.mov'});}};
  const session=createStoryCameraSession({getCamera:()=>camera,ensureMicrophone:mic,onCapture:async asset=>{calls.delivered.push(asset);if(capture)await capture(asset);},removeFile:async uri=>calls.deleted.push(uri),now:()=>time,schedule:(fn,ms)=>schedule(fn,ms),unschedule:id=>tasks.delete(id),every:(fn,ms)=>schedule(fn,ms,ms),clearEvery:id=>tasks.delete(id)});
  function ready(){session.ready(session.getSnapshot().generation);}
  session.setActive(true);ready();
  return {session,calls,ready,tasks,resolveRecord:value=>pendingRecord.resolve(value),rejectRecord:error=>pendingRecord.reject(error),async hold(){session.pressIn();session.longPress();await flush();ready();},tap(){session.pressIn();session.pressOut();session.press();},advance(ms){const end=time+ms;for(;;){const entry=[...tasks].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!entry)break;const [id,t]=entry;time=t.at;if(t.period)t.at+=t.period;else tasks.delete(id);t.fn();}time=end;}};
}
test('only a ready camera can capture; a photo preserves the native URI and dimensions',async()=>{
  const f=fixture();f.session.setActive(false);f.tap();assert.equal(f.calls.photos.length,0);
  f.session.setActive(true);f.tap();assert.equal(f.calls.photos.length,0);f.ready();f.tap();await flush();
  const state=f.session.getSnapshot();assert.equal(state.status,'preview');assert.equal(state.captured.uri,'file:///camera/real-photo.jpg');assert.equal(state.captured.width,1080);assert.equal(state.captured.type,'image');assert.equal(f.calls.delivered.length,0);
  assert.equal(f.calls.photos[0].skipProcessing,false);f.session.dispose();
});
test('hold switches to prepared video capture, release stops once, and never falls through to a photo',async()=>{
  const f=fixture();await f.hold();assert.equal(f.session.getSnapshot().status,'recording');
  f.advance(2500);f.session.pressOut();f.session.press();await flush();
  assert.equal(f.calls.records.length,1);assert.equal(f.calls.records[0].maxDuration,STORY_VIDEO_LIMIT_SECONDS);assert.equal(f.calls.records[0].maxFileSize,28*1024*1024);assert.equal(f.calls.records[0].codec,'avc1');assert.equal(f.calls.stops,1);assert.equal(f.calls.photos.length,0);
  assert.equal(f.session.getSnapshot().captured.duration,2500);assert.equal(f.session.getSnapshot().captured.type,'video');assert.equal(f.tasks.size,0);f.session.dispose();
});
test('release while microphone permission is pending cancels the intent without starting a late recording',async()=>{
  const permission=deferred();const f=fixture({mic:()=>permission.promise});
  f.session.pressIn();f.session.longPress();f.session.pressOut();permission.resolve(true);await flush();f.ready();f.session.press();
  assert.equal(f.calls.records.length,0);assert.equal(f.calls.photos.length,0);assert.equal(f.session.getSnapshot().status,'ready');f.session.dispose();
});
test('release during video camera startup rejects stale readiness and restores photo mode',async()=>{
  const f=fixture();f.session.pressIn();f.session.longPress();await flush();const stale=f.session.getSnapshot().generation;
  f.session.pressOut();f.session.ready(stale);assert.equal(f.calls.records.length,0);assert.equal(f.session.getSnapshot().nativeMode,'picture');
  f.ready();f.tap();await flush();assert.equal(f.calls.photos.length,1);f.session.dispose();
});
test('microphone denial leaves photo capture available with an explanatory error',async()=>{
  const f=fixture({mic:async()=>false});f.session.pressIn();f.session.longPress();await flush();f.session.pressOut();
  assert.equal(f.session.getSnapshot().permissionIssue,'microphone');assert.match(f.session.getSnapshot().error,/mikrofon/);
  f.tap();await flush();assert.equal(f.calls.photos.length,1);assert.equal(f.calls.records.length,0);f.session.dispose();
});
test('video mode supports accessible tap to start and tap to stop',async()=>{
  const f=fixture();f.session.setMode('video');f.ready();f.tap();await flush();f.ready();assert.equal(f.session.getSnapshot().status,'recording');
  f.advance(1200);f.tap();await flush();assert.equal(f.calls.stops,1);assert.equal(f.session.getSnapshot().status,'preview');f.session.dispose();
});
test('the 60 second limit uses native maxDuration and an independent deadline, and all timers end',async()=>{
  const f=fixture();await f.hold();f.advance(60000);await flush();
  assert.equal(f.calls.stops,1);assert.equal(f.session.getSnapshot().captured.duration,60000);assert.equal(f.tasks.size,0);assert.equal(cameraClock(60000),'1:00');f.session.dispose();
});
test('lens and mode remain fixed during recording while rear torch and zoom can change',async()=>{
  const f=fixture();await f.hold();const generation=f.session.getSnapshot().generation;
  f.session.flip();f.session.setMode('picture');f.session.ready(generation);f.session.toggleFlash();f.session.zoom(.1);
  assert.equal(f.session.getSnapshot().generation,generation);assert.equal(f.session.getSnapshot().status,'recording');assert.equal(f.session.getSnapshot().flash,'on');assert.equal(f.session.getSnapshot().zoom,.1);
  f.session.stop();await flush();f.session.dispose();
});
test('front/back switching resets flash and zoom, front flash is disabled, rear flash cycles',()=>{
  const f=fixture();f.session.toggleFlash();assert.equal(f.session.getSnapshot().flash,'on');f.session.toggleFlash();assert.equal(f.session.getSnapshot().flash,'auto');f.session.toggleFlash();assert.equal(f.session.getSnapshot().flash,'off');
  f.session.zoom(.4);f.session.flip();f.ready();assert.equal(f.session.getSnapshot().facing,'front');assert.equal(f.session.getSnapshot().zoom,0);f.session.toggleFlash();assert.equal(f.session.getSnapshot().flash,'off');
  f.session.flip();f.ready();assert.equal(f.session.getSnapshot().facing,'back');f.session.dispose();
});
test('backgrounding stops and discards the active recording; late callbacks cannot publish it',async()=>{
  const f=fixture({autoStop:false});await f.hold();f.advance(800);f.session.setActive(false);assert.equal(f.calls.stops,1);assert.equal(f.tasks.size,0);
  f.session.setActive(true);f.ready();assert.notEqual(f.session.getSnapshot().status,'ready');f.resolveRecord({uri:'file:///camera/cancelled.mov'});await flush();
  assert.deepEqual(f.calls.deleted,['file:///camera/cancelled.mov']);assert.equal(f.calls.delivered.length,0);assert.equal(f.session.getSnapshot().captured,null);f.ready();assert.equal(f.session.getSnapshot().status,'ready');f.session.dispose();
});
test('unmount during a photo removes its late cache result without delivering it',async()=>{
  const photo=deferred();const f=fixture({photo:()=>photo.promise});f.tap();f.session.dispose();photo.resolve({uri:'file:///camera/late.jpg'});await flush();
  assert.deepEqual(f.calls.deleted,['file:///camera/late.jpg']);assert.equal(f.calls.delivered.length,0);
});
test('retake cleans only camera-owned cache; confirm transfers ownership exactly once',async()=>{
  const f=fixture();f.tap();await flush();f.session.retake();await flush();assert.equal(f.calls.deleted.length,1);f.ready();f.tap();await flush();
  await Promise.all([f.session.confirm(),f.session.confirm()]);f.session.dispose();await flush();assert.equal(f.calls.delivered.length,1);assert.equal(f.calls.deleted.length,1);
});
test('a failed handoff keeps the capture for retry rather than deleting it',async()=>{
  let failing=true;const f=fixture({capture:async()=>{if(failing)throw Error('handoff failed');}});f.tap();await flush();await f.session.confirm();
  assert.equal(f.session.getSnapshot().status,'preview');assert.equal(f.calls.deleted.length,0);failing=false;await f.session.confirm();f.session.dispose();await flush();assert.equal(f.calls.deleted.length,0);
});
test('mount errors reject old callbacks, expose retry, and stop the native recorder safely',async()=>{
  const f=fixture();await f.hold();f.session.mountError({message:'Kamera başka bir uygulama tarafından kullanılıyor'},f.session.getSnapshot().generation);await flush();
  assert.equal(f.session.getSnapshot().status,'error');assert.equal(f.calls.stops,1);assert.equal(f.calls.delivered.length,0);f.session.retry();f.ready();assert.equal(f.session.getSnapshot().status,'ready');f.session.dispose();
});
test('countdown captures after the configured delay and cancels on leaving',async()=>{
  const f=fixture();f.session.toggleTimer();f.tap();assert.equal(f.session.getSnapshot().countdown,3);f.advance(2000);assert.equal(f.calls.photos.length,0);f.advance(1000);await flush();assert.equal(f.calls.photos.length,1);f.session.dispose();
  const g=fixture();g.session.toggleTimer();g.tap();g.advance(1000);g.session.setActive(false);g.advance(5000);await flush();assert.equal(g.calls.photos.length,0);assert.equal(g.tasks.size,0);g.session.dispose();
});
test('video metadata retains the real URI and does not repeatedly notify for identical values',async()=>{
  const f=fixture();await f.hold();f.advance(1000);f.session.pressOut();await flush();let updates=0;const off=f.session.subscribe(()=>updates++);
  f.session.updateVideoMetadata('file:///camera/real-video.mov',{duration:980,width:1080,height:1920});
  f.session.updateVideoMetadata('file:///camera/real-video.mov',{duration:980,width:1080,height:1920});
  assert.equal(updates,1);assert.equal(f.session.getSnapshot().captured.width,1080);off();f.session.dispose();
});

test('photo auto flash becomes off when entering video so torch feedback stays accurate',async()=>{
  const f=fixture();f.session.toggleFlash();f.session.toggleFlash();assert.equal(f.session.getSnapshot().flash,'auto');
  await f.hold();assert.equal(f.session.getSnapshot().flash,'off');f.session.stop();await flush();f.session.dispose();
});
