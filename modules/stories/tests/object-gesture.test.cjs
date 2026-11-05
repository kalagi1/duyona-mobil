const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {snapObject,NO_GUIDES,overTrash,doubleTap}=load('editor/objectGesture.ts');
test('center snapping uses point-sized capture/release bands and preserves scale/rotation',()=>{
 for(const [width,height] of [[320,568],[390,693],[430,764],[1080,1920]]){
  const t={x:.5+5/width,y:.5-5/height,scale:1.8,rotation:.3};
  let snap=snapObject(t,NO_GUIDES,width,height);assert.deepEqual(snap.guides,{x:true,y:true});assert.deepEqual(snap.value,{...t,x:.5,y:.5});
  snap=snapObject({...t,x:.5+10/width},snap.guides,width,height);assert.equal(snap.value.x,.5);
  snap=snapObject({...t,x:.5+14/width},snap.guides,width,height);assert.equal(snap.guides.x,false);assert.notEqual(snap.value.x,.5);
 }
});
test('trash hit testing accounts for canvas offsets and requires the visible circular target',()=>{
 assert.equal(overTrash(230,779,30,100,400,720),true);
 assert.equal(overTrash(271,779,30,100,400,720),true);
 assert.equal(overTrash(273,779,30,100,400,720),false);
 assert.equal(overTrash(30,800,30,100,400,720),false);
});
test('double tap requires both time and spatial proximity',()=>{
 const tap={time:1000,x:100,y:200};
 assert.equal(doubleTap(tap,{time:1279,x:110,y:202}),true);
 for(const next of [{time:1281,x:100,y:200},{time:1100,x:130,y:200},{time:999,x:100,y:200}])assert.equal(doubleTap(tap,next),false);
 assert.equal(doubleTap(null,tap),false);
});
