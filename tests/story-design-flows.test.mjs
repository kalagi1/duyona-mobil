import test from 'node:test';
import assert from 'node:assert/strict';
import { storyDateKey, storyMonthCells, storiesOnDate } from '../modules/stories/core/libraryModel.js';
import { saveStoryExports } from '../modules/stories/export/saveToDevice.js';

test('archive calendar starts Monday and preserves leap days and year boundaries',()=>{
  const feb=storyMonthCells(2024,1);
  assert.equal(feb.filter(Boolean).length,29);
  assert.equal(feb.findIndex(Boolean),3);
  assert.equal(feb.at(-1).key,'2024-02-29');
  const jan=storyMonthCells(2027,0);
  assert.equal(jan.filter(Boolean).length,31);
  assert.equal(jan.findIndex(Boolean),4);
  assert.equal(storyDateKey('not-a-date'),'');
});
test('archive day selection isolates real items without changing their order',()=>{
  const items=[{id:1,created_at:'2026-11-02T12:00:00'},{id:2,createdAt:'2026-11-03T12:00:00'},{id:3,updatedAt:'2026-11-02T14:00:00'}];
  assert.deepEqual(storiesOnDate(items,'2026-11-02').map(x=>x.id),[1,3]);
  assert.deepEqual(storiesOnDate(items,'2026-11-04'),[]);
});
const result=uri=>({status:'success',artifact:{uri}});
test('device save uses rendered artifacts, requests add-only permission, and skips failed exports',async()=>{
  const saved=[],permissions=[];
  const count=await saveStoryExports([result('file:///render.jpg'),{status:'failed'},result('file:///render.mp4')],async()=>({requestPermissionsAsync:async writeOnly=>{permissions.push(writeOnly);return{granted:true};},saveToLibraryAsync:async uri=>saved.push(uri)}));
  assert.deepEqual(permissions,[true]);assert.deepEqual(saved,['file:///render.jpg','file:///render.mp4']);assert.equal(count,2);
});
test('denied photo permission never attempts to write to the library',async()=>{
  let writes=0;
  await assert.rejects(saveStoryExports([result('file:///render.jpg')],async()=>({requestPermissionsAsync:async()=>({granted:false}),saveToLibraryAsync:async()=>writes++})),/izni gerekli/);
  assert.equal(writes,0);
});
test('partial device save reports the saved count and leaves remaining exports available',async()=>{
  const results=[result('file:///a.jpg'),result('file:///b.mp4')];let writes=0;
  await assert.rejects(saveStoryExports(results,async()=>({requestPermissionsAsync:async()=>({granted:true}),saveToLibraryAsync:async()=>{if(++writes===2)throw Error('disk full');}})),/1 medya kaydedildi/);
  assert.equal(results[1].artifact.uri,'file:///b.mp4');
});
