const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {cameraTemplates,emptyLayout,chooseLayout,putLayoutPhoto,finishLayout}=load('collage/draft.ts');
const {createComposition,validateComposition}=load('core/composition.ts');
const {constrainPlacement}=load('collage/placement.ts');
const photo=i=>({id:String(i),kind:'photo',uri:`file:///real-${i}.jpg`,width:1200,height:1600});
test('all camera layouts cover a single 9:16 canvas without overlaps or holes',()=>{
 assert.equal(cameraTemplates().length,8);
 for(const t of cameraTemplates()){
  let d=chooseLayout(emptyLayout(),t.id);
  for(let i=0;i<t.frames.length;i++)d=putLayoutPhoto(d,i,photo(i));
  const grid=finishLayout(d);validateComposition(createComposition('layout',grid));
  assert.equal(grid.cells.length,t.frames.length);
  assert.ok(Math.abs(t.frames.reduce((n,f)=>n+f.width*f.height,0)-1)<1e-10);
  for(let a=0;a<t.frames.length;a++)for(let b=a+1;b<t.frames.length;b++){
   const x=t.frames[a],y=t.frames[b];assert.ok(x.x+x.width<=y.x+1e-9||y.x+y.width<=x.x+1e-9||x.y+x.height<=y.y+1e-9||y.y+y.height<=x.y+1e-9);
  }
 }
});
test('changing cell count retains hidden photos and independent crops; deletion never shifts another photo',()=>{
 let d=chooseLayout(emptyLayout(),'grid-6');for(let i=0;i<6;i++)d=putLayoutPhoto(d,i,photo(i));
 const slots=d.slots.map((s,i)=>({...s,transform:{x:.3+i*.02,y:.7,scale:1.7,rotation:.1}}));d={...d,slots};
 const small=chooseLayout(d,'split-2');assert.deepEqual(small.slots,slots);assert.ok(small.selected<2);
 assert.deepEqual(chooseLayout(small,'grid-6').slots,slots);
 const removed={...d,slots:d.slots.map((s,i)=>i===1?null:s)};assert.throws(()=>finishLayout(removed),/karolara/);
 const replaced=putLayoutPhoto(removed,1,photo('gallery'));assert.equal(replaced.slots[2],slots[2]);assert.equal(replaced.slots[1].transform.scale,1);
 const collage=finishLayout(replaced);assert.deepEqual(collage.cells[3].transform,slots[3].transform);
 for(const cell of collage.cells){const t=constrainPlacement(cell.photo,1080*cell.frame.width,1920*cell.frame.height,cell.transform);assert.ok(t.scale>=1);}
});
test('incomplete layouts cannot export and unknown layouts never silently fall back',()=>{
 assert.throws(()=>finishLayout(emptyLayout()),/karolara/);
 assert.throws(()=>chooseLayout(emptyLayout(),'missing'),/Geçersiz/);
 assert.throws(()=>putLayoutPhoto(emptyLayout(),5,photo(1)),/Geçersiz/);
});
test('expanding a filled layout selects the new empty tile for both gallery and camera',()=>{
 let d=chooseLayout(emptyLayout(),'grid-2');d=putLayoutPhoto(d,0,photo(0));d=putLayoutPhoto(d,1,photo(1));
 assert.equal(chooseLayout(d,'grid-3').selected,2);
});
