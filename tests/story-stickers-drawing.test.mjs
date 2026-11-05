import test from 'node:test';
import assert from 'node:assert/strict';
import { createSticker, STICKER_TYPES, DUYONA_STICKER_GROUPS } from '../modules/stories/editor/stickers.js';
import { normalizeRecentEmoji, rememberEmoji, searchEmoji } from '../modules/stories/editor/emojiCatalog.js';
import { createStickerSearch, locationResults, mentionResults } from '../modules/stories/services/stickerSearchCore.js';
import { drawingEraseMask, eraseDrawingPrecisely, DEFAULT_DRAWING_TOOL } from '../modules/stories/editor/drawingBrushes.js';
import { createStoryDocument, createEditorState, storyEditorReducer as reduce } from '../modules/stories/core/document.js';
import { adaptPhotoExport } from '../modules/stories/export/adapter.js';
import { buildScenePlan, compareScenePlans } from '../modules/stories/export/sceneBuilder.js';
const doc = () => createStoryDocument({uri:'file:///test.jpg',width:1080,height:1920});
const ink = {id:'ink',type:'drawing',points:[[400,960],[680,960]],strokeWidth:60,width:60,x:0,y:0,scale:1,rotation:0};
const feature = {properties:{name:'İstanbul',country:'Türkiye',osm_id:1,osm_type:'R'},geometry:{coordinates:[28.97,41.01]}};
test('visual sticker forms validate questions, options and quiz answer without pretending to collect responses', () => {
 for(const kind of ['poll','question','quiz']){
  assert.equal(STICKER_TYPES[kind].enabled,false);
  assert.throws(()=>createSticker('a',kind,{question:'?',options:['A','B']}));
  const s=createSticker('a',kind,{mode:'visual',question:'Bugün nasıl hissediyorsun?',options:['İyi','Yorgun'],correctIndex:1});
  assert.equal(s.payload.interactive,false);assert.equal(s.payload.mode,'visual');
 }
 assert.throws(()=>createSticker('a','quiz',{mode:'visual',question:'?',options:['A','B'],correctIndex:2}));
 assert.throws(()=>createSticker('a','poll',{mode:'visual',question:'?',options:['A','']}));
 assert.throws(()=>createSticker('a','question',{mode:'visual',question:'  '}));
 assert.throws(()=>createSticker('a','gif','fake.gif'));assert.equal(DUYONA_STICKER_GROUPS.length,5);
});
test('emoji recents remain bounded, valid and unique; Turkish category search returns real emoji', () => {
 const recent=rememberEmoji(['✨','🌿','✨'],'🌿');assert.deepEqual(recent,['🌿','✨']);
 assert.deepEqual(normalizeRecentEmoji(['not emoji',null,'🤍']),['🤍']);
 assert.ok(searchEmoji('doğa').includes('🌿'));assert.ok(searchEmoji('', 'recent', recent).includes('✨'));
 assert.ok(createSticker('emoji','emoji','🫶').background==='transparent');
});
test('mention search uses the existing q parameter and passes cancellation without manufacturing accounts', async () => {
 const calls=[],controller=new AbortController();
 const service=createStickerSearch({apiGet:async(...args)=>{calls.push(args);return{data:[{id:7,username:'test_account',name:'Test',avatar_url:'/avatar.png'}]};}});
 assert.deepEqual(await service.mentions('a'),[]);assert.equal(calls.length,0);
 const results=await service.mentions('@@test_account ',controller.signal);
 assert.equal(calls[0][0],'/users/search');assert.deepEqual(calls[0][1].params,{q:'test_account'});assert.equal(calls[0][1].signal,controller.signal);
 assert.equal(results[0].id,7);assert.equal(results[0].avatarUri,'/avatar.png');assert.deepEqual(mentionResults({data:[{username:'no_id'}]}),[]);
 const sticker=createSticker('mention','mention',results[0]);assert.equal(sticker.payload.userId,7);assert.equal(sticker.payload.avatarUri,'/avatar.png');
});
test('typed location search sends no device coordinates or auth, caches results and preserves actual place metadata', async () => {
 const calls=[],service=createStickerSearch({fetchImpl:async(...args)=>{calls.push(args);return{ok:true,json:async()=>({features:[feature]})};}});
 const result=await service.locations('İstanbul');await service.locations('İstanbul');assert.equal(calls.length,1);
 const url=new URL(calls[0][0]);assert.deepEqual([...url.searchParams.keys()],['q','limit']);assert.equal(url.searchParams.get('q'),'İstanbul');assert.deepEqual(calls[0][1].headers,{Accept:'application/json'});
 const sticker=createSticker('place','location',result[0]);assert.equal(sticker.payload.latitude,41.01);assert.equal(sticker.payload.longitude,28.97);assert.equal(sticker.payload.placeId,'R-1');
 assert.deepEqual(locationResults({features:[{...feature,geometry:{coordinates:[181,94]}}]}),[]);
});
test('location errors and cancellation propagate; failed requests are never cached as empty success', async () => {
 let count=0;const service=createStickerSearch({fetchImpl:async()=>{count++;return{ok:false,status:429};}});
 await assert.rejects(service.locations('Ankara'),/yoğun/);await assert.rejects(service.locations('Ankara'));assert.equal(count,2);
 const controller=new AbortController();controller.abort();
 const cancelled=createStickerSearch({fetchImpl:async(_,options)=>{options.signal.throwIfAborted();}});
 await assert.rejects(cancelled.locations('Ankara',controller.signal),{name:'AbortError'});
});
test('eraser masks preserve stroke identity, z order, hidden drawings, text and media, and reject invalid paths', () => {
 const text={id:'text',type:'text',text:'safe'},hidden={...ink,id:'hidden',visible:false},layers=[text,ink,hidden];
 const erased=eraseDrawingPrecisely(layers,[[540,960],[540,961]],9);
 assert.equal(erased.length,3);assert.equal(erased[0],text);assert.equal(erased[2],hidden);assert.equal(erased[1].id,'ink');assert.deepEqual(erased[1].points,ink.points);assert.equal(erased[1].erasures[0].radius,9);
 assert.equal(eraseDrawingPrecisely(layers,[[1,1]],9),layers);assert.equal(eraseDrawingPrecisely(layers,[[NaN,1]],9),layers);
});
test('eraser inverse transformation keeps holes attached to rotated and scaled strokes', () => {
 const layer={...ink,x:100,y:200,scale:2,rotation:Math.PI/2};
 const mask=drawingEraseMask(layer,[[640,1180]],20);
 assert.ok(Math.abs(mask.points[0][0]-550)<1e-7);assert.ok(Math.abs(mask.points[0][1]-960)<1e-7);assert.equal(mask.radius,10);
});
test('brush settings, partial erasing and clear participate in the existing history and survive serialization', () => {
 let state=createEditorState(doc());
 state=reduce(state,{type:'drawing-settings',patch:{kind:'marker',color:'#B55239',width:34}});
 assert.equal(state.document.drawingTool.kind,'marker');state=reduce(state,{type:'undo'});assert.deepEqual(state.document.drawingTool||DEFAULT_DRAWING_TOOL,DEFAULT_DRAWING_TOOL);
 state=reduce(state,{type:'redo'});state=reduce(state,{type:'add-layer',layer:{...ink,brushKind:'marker'}});
 state=reduce(state,{type:'erase-precise',points:[[540,960],[540,961]],radius:10});assert.equal(state.document.layers[0].erasures.length,1);
 const serialized=JSON.parse(JSON.stringify(state.document));assert.equal(serialized.layers[0].erasures[0].radius,10);
 state=reduce(state,{type:'undo'});assert.equal(state.document.layers[0].erasures,undefined);
 state=reduce(state,{type:'redo'});state=reduce(state,{type:'clear-drawing'});assert.equal(state.document.layers.length,0);
 state=reduce(state,{type:'undo'});assert.equal(state.document.layers[0].erasures.length,1);assert.equal(state.document.drawingTool.width,34);
});
test('photo composition retains sticker metadata and drawing masks with identical preview/export geometry', () => {
 let state=createEditorState(doc());
 for(const layer of [createSticker('emoji','emoji','🌿'),createSticker('poll','poll',{mode:'visual',question:'Bugün?',options:['İyi','Sakin']}),{...ink,brushKind:'neon'}]) state=reduce(state,{type:'add-layer',layer});
 state=reduce(state,{type:'update-layer',id:'emoji',patch:{x:80,y:90,scale:1.7,rotation:.7}});
 state=reduce(state,{type:'erase-precise',points:[[540,960],[540,961]],radius:10});
 const spec=adaptPhotoExport(state.document);assert.deepEqual(spec.document.layers.map(x=>x.id),['emoji','poll','ink']);
 assert.equal(spec.document.layers[2].erasures[0].radius,10);assert.equal(spec.document.layers[1].payload.interactive,false);
 assert.equal(compareScenePlans(buildScenePlan(spec.document,390),buildScenePlan(spec.document,1080)).matches,true);
});
test('photo export rejects animated GIFs and active interactive stickers rather than baking false functionality', () => {
 for(const [layer,code] of [[{id:'gif',type:'sticker',stickerType:'gif'},'ANIMATED_STICKER_UNSUPPORTED'],[{id:'poll',type:'sticker',stickerType:'poll',payload:{interactive:true}},'INTERACTIVE_STICKER_UNSUPPORTED']]){
  const document=doc();document.layers=[layer];assert.throws(()=>adaptPhotoExport(document),e=>e.code===code);
 }
});
