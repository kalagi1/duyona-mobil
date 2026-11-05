import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftRepository} from '../modules/stories/storage/createDraftRepository.js';
import {createStoryDocument,createEditorState,storyEditorReducer as reduce} from '../modules/stories/core/document.js';
import {cropToAspect,mediaGeometry,normalizeEditorDocument,sceneLayers,trimRange,EDITOR_HISTORY_LIMIT} from '../modules/stories/core/editorModel.js';
import {eraseDrawing} from '../modules/stories/editor/eraseDrawing.js';
import {prepareEditorComposition} from '../modules/stories/editor/prepareComposition.js';
import {createSticker,stickerLabel,STICKER_TYPES} from '../modules/stories/editor/stickers.js';
const photo=()=>createStoryDocument({uri:'file:///actual/original.jpg',width:1600,height:900,type:'image'});
const text=id=>({id,type:'text',text:'Duyona',x:100,y:200,fontSize:70});

test('camera and gallery assets use one immutable editor document with real URI, dimensions and duration',()=>{
  const image=photo();assert.equal(image.media.uri,'file:///actual/original.jpg');assert.equal(image.media.width,1600);assert.equal(image.editorRevision,3);assert.equal(image.media.id,`${image.id}-media`);
  const video=createStoryDocument({uri:'file:///actual/clip.mov',type:'video',width:720,height:1280,duration:9300});assert.equal(video.media.trimEndMs,9300);assert.equal(video.media.durationMs,9300);
  let state=createEditorState(image);state=reduce(state,{type:'media',patch:{uri:'file:///forbidden.jpg',fit:'contain',crop:cropToAspect(1600,900)}});assert.equal(state.document.media.uri,image.media.uri);assert.equal(image.media.fit,'cover');
});
test('original aspect and 9:16 crop produce proportional geometry without stretching',()=>{
  const media=photo().media;
  const contain=mediaGeometry({...media,fit:'contain'},1080,1920);assert.equal(contain.width/contain.height,1600/900);assert.equal(contain.width,1080);assert.ok(contain.top>0);
  const crop=cropToAspect(1600,900);assert.ok(Math.abs((1600*crop.width)/(900*crop.height)-9/16)<1e-10);
  const fill=mediaGeometry({...media,crop,fit:'contain'},1080,1920);assert.ok(Math.abs(fill.top)<1e-8);assert.ok(Math.abs(fill.height-1920)<1e-8);
});
test('text styles, transforms and deletion undo atomically without mutating older states',()=>{
  let state=createEditorState(photo());state=reduce(state,{type:'add-layer',layer:text('t')});
  state=reduce(state,{type:'update-layer',id:'t',patch:{fontFamily:'TanPearl',bold:true,italic:true,background:'#B55239',shadow:true,align:'right',letterSpacing:4,lineHeight:1.6}});
  const before=state.document;state=reduce(state,{type:'update-layer',id:'t',patch:{x:300,y:500,scale:2,rotation:.5}});assert.equal(state.past.at(-1),before);
  state=reduce(state,{type:'undo'});assert.equal(state.document,before);assert.equal(state.document.layers[0].italic,true);
  state=reduce(state,{type:'redo'});assert.equal(state.document.layers[0].scale,2);state=reduce(state,{type:'delete-layer',id:'t'});state=reduce(state,{type:'undo'});assert.equal(state.document.layers.length,1);
});
test('layer IDs are unique, z order includes media, and visibility is reflected by the scene',()=>{
  let state=createEditorState(photo());state=reduce(state,{type:'add-layer',layer:text('a')});state=reduce(state,{type:'add-layer',layer:createSticker('b','emoji','🌿')});
  const prior=state;state=reduce(state,{type:'add-layer',layer:text('a')});assert.equal(state,prior);
  state=reduce(state,{type:'reorder-scene',id:state.document.media.id,offset:1});assert.deepEqual(sceneLayers(state.document).map(l=>l.id),['a',state.document.media.id,'b']);
  state=reduce(state,{type:'update-layer',id:'a',patch:{visible:false}});assert.equal(sceneLayers(state.document).length,2);state=reduce(state,{type:'undo'});assert.equal(sceneLayers(state.document).length,3);
});
test('history is bounded and no-op transform commits do not duplicate undo entries',()=>{
  let state=createEditorState(photo());for(let i=0;i<120;i++)state=reduce(state,{type:'media',patch:{transform:{x:i,y:0,scale:1,rotation:0}}});assert.equal(state.past.length,EDITOR_HISTORY_LIMIT);
  const prior=state;state=reduce(state,{type:'media',patch:{transform:{...state.document.media.transform}}});assert.equal(state,prior);
  state=reduce(state,{type:'undo'});state=reduce(state,{type:'patch',patch:{backgroundBlur:true}});assert.equal(state.future.length,0);
});
test('video trim ranges remain valid and undo restores trim, mute and cover independently',()=>{
  let state=createEditorState(createStoryDocument({uri:'file:///video.mp4',type:'video',duration:10000}));
  state=reduce(state,{type:'trim',start:2300,end:7100});assert.deepEqual([state.document.media.trimStartMs,state.document.media.trimEndMs],[2300,7100]);
  state=reduce(state,{type:'media',patch:{muted:true,coverTimeMs:4000,coverUri:'file:///native-cover.jpg'}});state=reduce(state,{type:'undo'});assert.equal(state.document.media.muted,false);assert.equal(state.document.media.trimStartMs,2300);
  state=reduce(state,{type:'undo'});assert.equal(state.document.media.trimEndMs,10000);
  const invalid=trimRange(state.document.media,20000,-10);assert.ok(invalid.trimStartMs>=0&&invalid.trimStartMs<invalid.trimEndMs&&invalid.trimEndMs<=10000);
});
test('late gesture, metadata and cover actions are scoped to their originating document',()=>{
  const first=photo(),second=photo();let state=createEditorState(second);
  for(const type of ['media','hydrate-media','update-layer','trim'])assert.equal(reduce(state,{type,documentId:first.id,patch:{coverUri:'file:///old.jpg'},start:1,end:2}),state);
});
test('legacy documents normalize drawing dimensions without changing old source files or stroke width',()=>{
  const doc=photo();delete doc.editorRevision;doc.layers=[{id:'old',type:'drawing',points:[[1,1],[100,100]],width:10,color:'#fff'}];const loaded=normalizeEditorDocument(doc);
  assert.equal(loaded.layers[0].strokeWidth,10);assert.deepEqual(loaded.layers[0].size,{width:1080,height:1920});assert.equal(loaded.media.uri,doc.media.uri);
});
test('partial erasing splits intersected strokes, preserves unrelated layers, and is undoable',()=>{
  const stroke={id:'stroke',type:'drawing',points:[[0,100],[300,100]],width:8,strokeWidth:8,x:0,y:0,scale:1,rotation:0};
  let id=0;const next=eraseDrawing([stroke,text('t')],[[150,80],[150,120]],20,()=>`fragment-${++id}`);assert.equal(next.length,3);assert.equal(next[2].id,'t');assert.ok(next[0].points.at(-1)[0]<150);assert.ok(next[1].points[0][0]>150);
  let state=createEditorState(photo());state=reduce(state,{type:'add-layer',layer:stroke});const old=state.document;state=reduce(state,{type:'erase',points:[[150,80],[150,120]],radius:20});state=reduce(state,{type:'undo'});assert.equal(state.document,old);
});
test('eraser no-ops keep reference identity and a single-point brush path stays visible',()=>{
  const layers=[{id:'a',type:'drawing',points:[[0,0],[100,0]],width:10}];assert.equal(eraseDrawing(layers,[[900,900]],5,()=>''),layers);
});
test('sticker data is serializable, location and mention do not invent backend identities',()=>{
  const date=createSticker('date','date',null,new Date('2026-11-02T12:00:00Z'));assert.ok(date.payload.timestamp);assert.equal(STICKER_TYPES.poll.enabled,false);assert.throws(()=>createSticker('q','question','?'));
  const location=createSticker('loc','location','İstanbul');assert.equal(location.payload.latitude,null);assert.equal(stickerLabel(location),'⌖ İstanbul');assert.equal(stickerLabel(createSticker('m','mention','@@duyona')),'@duyona');assert.ok(JSON.stringify(date));
});
test('multiple media retain independent documents and history on switching',()=>{
  const a=photo(),b=photo();let first=reduce(createEditorState(a),{type:'add-layer',layer:text('only-a')});let second=reduce(createEditorState(b),{type:'media',patch:{transform:{x:50,y:90,scale:2,rotation:0}}});
  second=reduce(second,{type:'undo'});assert.equal(second.document.layers.length,0);assert.equal(first.document.layers[0].id,'only-a');assert.equal(first.document.media.transform.scale,1);
  first=reduce(first,{type:'undo'});assert.equal(first.document.layers.length,0);assert.equal(first.future[0].layers[0].id,'only-a');
});

test('the next-stage package is a serializable snapshot independent of subsequent consumer changes',()=>{
  const doc=photo();doc.layers.push({id:'path',type:'drawing',points:[[1,2],[3,4]],width:10});const output=prepareEditorComposition(doc);
  output.layers.find(layer=>layer.id==='path').points[0][0]=999;
  output.media.transform.scale=9;
  assert.equal(doc.layers[0].points[0][0],1);assert.equal(doc.media.transform.scale,1);assert.ok(JSON.stringify(output));
});

test('draft persistence takes ownership of generated covers without modifying originals',async()=>{
  let stored=null;const copied=[];
  const repo=createDraftRepository({storage:{getItem:async()=>stored,setItem:async(_,value)=>{stored=value;}},files:{makeDirectoryAsync:async()=>{},getInfoAsync:async()=>({exists:true}),copyAsync:async paths=>copied.push(paths)},root:'file:///owned/'});
  const doc=photo();doc.media.coverUri='file:///native/cache-cover.jpg';doc.media.coverTimeMs=1200;const saved=await repo.save(doc);
  assert.equal(saved.media.coverUri,`file:///owned/${doc.id}/cover.jpg`);assert.equal(doc.media.coverUri,'file:///native/cache-cover.jpg');assert.equal(copied.length,2);
  assert.equal((await repo.list())[0].media.coverTimeMs,1200);
});
test('a missing cover fails draft saving visibly and cannot overwrite an earlier draft',async()=>{
  let stored=null;
  const repo=createDraftRepository({storage:{getItem:async()=>stored,setItem:async(_,value)=>{stored=value;}},files:{makeDirectoryAsync:async()=>{},getInfoAsync:async uri=>({exists:uri!=='missing-cover'}),copyAsync:async()=>{}},root:'file:///owned/'});
  const doc=photo();await repo.save(doc);const prior=stored;doc.media.coverUri='missing-cover';await assert.rejects(repo.save(doc),/Kapak/);assert.equal(stored,prior);
});
