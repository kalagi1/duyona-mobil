const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const {parseFeed,activeItem,initialPosition,movePosition,photoProgress,videoProgress,PHOTO_DURATION_MS}=load('viewer/feed.ts');
const now=Date.parse('2026-11-05T12:00:00Z');
const item=(id,seen=false)=>({id,media_type:'image',created_at:'2026-11-05T11:00:00Z',expires_at:'2026-11-06T11:00:00Z',seen});
const raw=[{user:{id:1,name:'One'},items:[item(11,true),item(12)]},{user:{id:2,name:'Two'},items:[item(21),item(22)]}];
test('feed validates real response, uses server time and caps lifetime at 24h',()=>{
 const groups=parseFeed(raw,'Thu, 05 Nov 2026 12:00:00 GMT',now+3600000);
 assert.equal(groups.length,2);assert.equal(groups[0].serverOffsetMs,-3600000);
 assert.equal(parseFeed(raw,'Thu, 06 Nov 2026 12:00:00 GMT',now).length,0);
 assert.equal(activeItem({...groups[0].items[0],expires_at:'2026-11-09T12:00:00Z'},now+24*3600000),false);
 assert.equal(activeItem({...groups[0].items[0],expires_at:'2026-11-05T11:59:59Z'},now),false);
 assert.equal(parseFeed([{user:{id:1},items:[item(-1),{...item(1),created_at:'bad'}]}],null,now).length,0);
 assert.throws(()=>parseFeed({data:[]},null,now));
});
test('initial selection resumes first unseen, supports exact item and fails closed for unavailable profile',()=>{
 const groups=parseFeed(raw,null,now);
 assert.deepEqual(initialPosition(groups,1),{group:0,item:1});
 assert.deepEqual(initialPosition(groups,1,11),{group:0,item:0});
 assert.equal(initialPosition(groups,3),null);
 assert.equal(initialPosition(groups,1,999),null);
});
test('forward/back cross user boundaries, last forward closes, first backward stays',()=>{
 const groups=parseFeed(raw,null,now);
 assert.deepEqual(movePosition(groups,{group:0,item:1},1),{group:1,item:0});
 assert.deepEqual(movePosition(groups,{group:1,item:0},-1),{group:0,item:1});
 assert.equal(movePosition(groups,{group:1,item:1},1),null);
 assert.deepEqual(movePosition(groups,{group:0,item:0},-1),{group:0,item:0});
});
test('photo clock advances only while ready and playing, background gaps cannot skip a whole slide',()=>{
 assert.equal(photoProgress(1000,100,false),1000);
 assert.equal(photoProgress(1000,100,true),1100);
 assert.equal(photoProgress(1000,30000,true),1250);
 assert.equal(photoProgress(PHOTO_DURATION_MS-10,20,true),PHOTO_DURATION_MS);
 assert.equal(photoProgress(1000,-1,true),1000);
});
test('video progress comes from decoded timeline, never a guessed photo duration',()=>{
 assert.equal(videoProgress(5,20),.25);assert.equal(videoProgress(20,20),1);
 assert.equal(videoProgress(30,20),1);assert.equal(videoProgress(4,0),0);assert.equal(videoProgress(4,NaN),0);
});

const {viewerGestures}=load('viewer/gestures.ts');
function gestureFixture(){
 let now=0;const calls=[];
 const io=viewerGestures({now:()=>now,width:()=>390,hold:value=>calls.push(['hold',value]),translate:value=>calls.push(['translate',value]),reset:()=>calls.push(['reset']),close:()=>calls.push(['close']),move:value=>calls.push(['move',value])});
 const touch=x=>({nativeEvent:{pageX:x}}), movement=(dy=0,dx=0,vy=0)=>({dx,dy,vy});
 return {io,calls,touch,movement,time:ms=>{now=ms;}};
}
test('quick left/right taps navigate while a long hold resumes without navigation',()=>{
 for(const [x,direction] of [[20,-1],[300,1]]){
  const f=gestureFixture();f.io.onPanResponderGrant();f.time(100);f.io.onPanResponderRelease(f.touch(x),f.movement());
  assert.deepEqual(f.calls,[['hold',true],['hold',false],['reset'],['move',direction]]);
 }
 const f=gestureFixture();f.io.onPanResponderGrant();f.time(900);f.io.onPanResponderRelease(f.touch(300),f.movement());assert.ok(!f.calls.some(c=>c[0]==='move'));
});
test('downward drag and quick flick close; interrupted gestures restore playback',()=>{
 for(const [dy,vy] of [[120,0],[40,1]]){const f=gestureFixture();f.io.onPanResponderGrant();f.io.onPanResponderMove(f.touch(100),f.movement(dy));f.io.onPanResponderRelease(f.touch(100),f.movement(dy,0,vy));assert.deepEqual(f.calls.at(-1),['close']);assert.ok(!f.calls.some(c=>c[0]==='move'));}
 const f=gestureFixture();f.io.onPanResponderGrant();f.io.onPanResponderTerminate();assert.deepEqual(f.calls,[['hold',true],['hold',false],['reset']]);
});

test('an expired or deleted deep-linked Story never falls back to a different Story',()=>{
 const groups=parseFeed(raw,null,now);
 assert.equal(initialPosition(groups,1,999),null);
 assert.deepEqual(initialPosition(groups,1,11),{group:0,item:0});
});
