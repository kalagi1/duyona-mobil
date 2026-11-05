import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createStoryDocument, createEditorState, storyEditorReducer } from '../modules/stories/core/document.js';
import { prepareEditorComposition } from '../modules/stories/editor/prepareComposition.js';
import { adaptVideoExport, normalizeVideoRange } from '../modules/stories/export/video/adapter.js';
import { validateVideoFile } from '../modules/stories/export/video/validateVideo.js';
import { createVideoExportManager } from '../modules/stories/export/video/manager.js';
import { createMixedExportManager } from '../modules/stories/export/mixedManager.js';
import { createDraftRepository } from '../modules/stories/storage/createDraftRepository.js';
const source={width:1920,height:1080,durationMs:10000,fps:29.97,hasAudio:true};
const doc=(id='video')=>{const d=createStoryDocument({uri:`file:///source/${id}.mp4`,type:'video',width:1080,height:1920,duration:10000});return{...d,id,media:{...d.media,id:`${id}-media`,durationMs:10000,trimStartMs:2000,trimEndMs:7000,coverTimeMs:4000}};};
const layer=(id,zIndex,visible=true)=>({id,type:'sticker',kind:'emoji',payload:'🌿',x:100,y:200,width:300,height:120,scale:1.5,rotation:.4,zIndex,visible});
test('video adapter consumes real editor trim and separate cover models with authoritative native source dimensions',()=>{
  const d=doc(),spec=adaptVideoExport(prepareEditorComposition(d),source);assert.equal(spec.output.startMs,2000);assert.equal(spec.output.endMs,7000);assert.equal(spec.output.durationMs,5000);assert.equal(spec.output.coverTimeMs,2000);assert.equal(spec.document.media.width,1920);assert.equal(spec.output.fps,29.97);assert.equal(spec.output.width,1080);assert.equal(spec.output.height,1920);assert.equal(spec.output.format,'mp4');
});
test('negative/excess trim values clamp to actual duration, invalid/inverted intervals fail, cover clamps safely',()=>{
  assert.equal(normalizeVideoRange({trimStartMs:-100,trimEndMs:20000},10000).durationMs,10000);
  assert.equal(normalizeVideoRange({trimStartMs:2000,trimEndMs:7000,coverTimeMs:-100},10000).coverTimeMs,0);
  assert.ok(normalizeVideoRange({trimStartMs:2000,trimEndMs:7000,coverTimeMs:9000},10000).coverTimeMs<5000);
  for(const m of [{trimStartMs:9000,trimEndMs:2000},{trimStartMs:20000},{trimStartMs:2000,trimEndMs:2000}])assert.throws(()=>normalizeVideoRange(m,10000),{code:'RANGE'});
});
test('mute is applied to encoded output requirements and absent audio never creates an audio track',()=>{
  const d=doc();assert.equal(adaptVideoExport(d,source).output.hasAudio,true);d.media.muted=true;assert.equal(adaptVideoExport(d,source).output.hasAudio,false);d.media.muted=false;assert.equal(adaptVideoExport(d,{...source,hasAudio:false}).output.hasAudio,false);
});
test('overlays split around the video in sorted scene order and retain every visible layer style',()=>{
  const d=doc();d.media.zIndex=2;d.layers=[layer('front',4),layer('hidden',5,false),layer('back',1),{...layer('text',3),type:'text',text:'Duyona',fontFamily:'TanPearl',shadow:true},{...layer('ink',6),type:'drawing',points:[[1,2],[3,4]],strokeWidth:20,size:{width:1080,height:1920}}];
  const before=JSON.stringify(d),s=adaptVideoExport(d,source);assert.deepEqual(s.under.map(l=>l.id),['back']);assert.deepEqual(s.over.map(l=>l.id),['text','front','ink']);assert.equal(s.over[0].shadow,true);assert.equal(s.over[2].strokeWidth,20);assert.equal(JSON.stringify(d),before);
  d.media.visible=false;assert.equal(adaptVideoExport(d,source).under.length,0);assert.equal(adaptVideoExport(d,source).over.length,4);
});
test('crop, pan, zoom, rotation, blur and custom aspect stay in canonical coordinates',()=>{
  const d=doc();d.canvas={width:1080,height:1350};d.backgroundBlur=true;d.media.crop={x:.2,y:.1,width:.6,height:.8};d.media.transform={x:-120,y:70,scale:2,rotation:.8};const spec=adaptVideoExport(d,source);assert.deepEqual(spec.transform,d.media.transform);assert.equal(spec.blur,true);assert.equal(spec.output.height,1350);assert.equal(spec.geometry.left<0,true);assert.equal(spec.geometry.width>1080,true);
});
test('unsupported HDR/FPS and invalid encoder sizes fail explicitly without metadata-only success',()=>{
  assert.throws(()=>adaptVideoExport(doc(),{...source,width:7680,height:4320}),{code:'SOURCE_TOO_LARGE'});assert.throws(()=>adaptVideoExport(doc(),{...source,hdr:true}),{code:'HDR_UNSUPPORTED'});assert.throws(()=>adaptVideoExport(doc(),{...source,fps:240}),{code:'FPS_UNSUPPORTED'});assert.throws(()=>adaptVideoExport({...doc(),canvas:{width:1081,height:1920}},source),{code:'OUTPUT_SIZE'});
});
const expected={width:1080,height:1920,durationMs:5000,hasAudio:true,fps:30};
const actual={...expected,codec:'avc1',audioCodec:'aac',rotation:0};
const filesForValidation={getInfoAsync:async()=>({exists:true,size:4000}),readAsStringAsync:async()=>Buffer.from([0,0,0,32,...Buffer.from('ftypisom'),...Array(20).fill(0)]).toString('base64')};
test('MP4 validation checks actual duration, dimensions, orientation, video and audio codecs and channel presence',async()=>{
  const result=await validateVideoFile('file:///out',expected,{files:filesForValidation,probe:async()=>actual});assert.equal(result.format,'mp4');
  for(const patch of [{durationMs:10000},{width:720},{hasAudio:false},{codec:'hevc'},{audioCodec:'opus'},{rotation:90}])await assert.rejects(validateVideoFile('x',expected,{files:filesForValidation,probe:async()=>({...actual,...patch})}),{code:'INVALID_VIDEO_OUTPUT'});
});
test('corrupt/empty/non-MP4 native output cannot be reported as success',async()=>{
  await assert.rejects(validateVideoFile('x',expected,{files:{getInfoAsync:async()=>({exists:false})},probe:async()=>actual}));
  await assert.rejects(validateVideoFile('x',expected,{files:{...filesForValidation,readAsStringAsync:async()=>Buffer.alloc(32).toString('base64')},probe:async()=>actual}));
});
function harness(options={}){
  const map=new Map(),deleted=[],calls=[],saved=[];let active=0,peak=0;
  const files={makeDirectoryAsync:async()=>{},getInfoAsync:async uri=>({exists:map.has(uri)}),copyAsync:async({from,to})=>{assert.ok(map.has(from));map.set(to,map.get(from));},deleteAsync:async uri=>{deleted.push(uri);for(const p of map.keys())if(p===uri||uri.endsWith('/')&&p.startsWith(uri))map.delete(p);}};
  const driver={probe:async uri=>{if(uri.includes('broken'))throw Object.assign(Error('Bozuk video'),{code:'CORRUPT_VIDEO'});return source;},exportVideo:async(config,{signal,onProgress})=>{active++;peak=Math.max(peak,active);calls.push(config);try{onProgress(.3);await options.encode?.(config,signal);signal.throwIfAborted();map.set(config.outputUri,'mp4');map.set(config.coverUri,'cover');return{coverTimeMs:config.coverTimeMs};}finally{active--;}}};
  const overlays={render:async spec=>{const uri='file:///native/'+calls.length+'-'+spec.signature+'.png';map.set(uri,'png');return uri;},release:uri=>files.deleteAsync(uri)};
  const manager=createVideoExportManager({files,temporaryRoot:'file:///tmp/',driver,overlays,validate:async(uri,exp)=>({...actual,...exp,uri,fileSize:4000}),validateCover:async()=>{},persist:async({original,artifact,index})=>{await options.persist?.(artifact);saved.push(index);return{...original,videoExport:{...artifact,uri:`file:///documents/${original.id}.mp4`,coverUri:`file:///documents/${original.id}.jpg`}};},makeId:()=> 'batch'});
  return{manager,map,deleted,calls,saved,files,get peak(){return peak;}};
}
test('multiple videos encode sequentially, use distinct trim state, persist global indices, clean temporary files and preserve originals',async()=>{
  const h=harness(),a=doc('a'),b=doc('b');b.media.trimEndMs=9000;b.layers=[layer('s',3)];const snapshot=JSON.stringify([a,b]);const report=await h.manager.exportSequence([a,b],{indexOffset:3});assert.equal(report.successful,2);assert.equal(h.peak,1);assert.equal(h.calls[1].endMs,9000);assert.deepEqual(h.saved,[3,4]);assert.equal(h.map.size,0);assert.equal(JSON.stringify([a,b]),snapshot);assert.ok(h.deleted.some(p=>p.endsWith('cover.jpg')));
});
for(const kind of ['source','codec','timeout','persist'])test(`${kind} failure preserves successful siblings and cleans all staged video/overlay/cover files`,async()=>{
  const h=harness({encode:async c=>{if(kind!=='source'&&kind!=='persist'&&c.sourceUri.includes('bad'))throw Object.assign(Error(kind),{code:kind==='timeout'?'TIMEOUT':'VIDEO_CODEC_ERROR'});},persist:async artifact=>{if(kind==='persist'&&artifact.sourceUri.includes('bad'))throw Error('storage');}});
  const items=[doc('a'),doc(kind==='source'?'broken':'bad'),doc('c')];items[1].layers=[layer('s',3)];const report=await h.manager.exportSequence(items);assert.deepEqual(report.results.map(r=>r.status),['success','failed','success']);assert.equal(h.map.size,0);
});
test('cancel during native encoding prevents persistence and stops subsequent videos',async()=>{
  let release,entered;const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);const h=harness({encode:async()=>{entered();await gate;}});const pending=h.manager.exportSequence([doc('a'),doc('b')]);await started;await assert.rejects(h.manager.exportSequence([doc('other')]),{code:'BUSY'});h.manager.cancel();release();const report=await pending;assert.equal(report.cancelled,2);assert.equal(h.saved.length,0);assert.equal(h.map.size,0);
});
test('mixed manager preserves photo/video order and results while isolating a video failure',async()=>{
  const seen=[],photo={cancel(){},exportSequence:async([d],opts)=>{seen.push([d.id,opts.indexOffset]);return{results:[{status:'success',documentId:d.id,document:d}],cleanupErrors:[]};}},video={...photo,exportSequence:async([d],opts)=>{seen.push([d.id,opts.indexOffset]);if(d.id==='bad')throw Error('codec');return{results:[{status:'success',documentId:d.id,document:d}],cleanupErrors:[]};}};
  const image={...doc('photo'),media:{...doc().media,type:'image'}},manager=createMixedExportManager(photo,video),report=await manager.exportSequence([doc('v1'),image,doc('bad'),doc('v2')]);assert.deepEqual(seen,[['v1',0],['photo',1],['bad',2],['v2',3]]);assert.deepEqual(report.results.map(r=>r.status),['success','success','failed','success']);assert.deepEqual(report.results.map(r=>r.index),[0,1,2,3]);
});
test('video draft commit validates both owned files and rolls back new files if storage fails',async()=>{
  const h=harness(),values=new Map();let fail=false,validations=0;const storage={getItem:async k=>values.get(k),setItem:async(k,v)=>{if(fail)throw Error('disk full');values.set(k,v);}};
  const repo=createDraftRepository({files:h.files,storage,root:'file:///documents/',validateVideoExport:async a=>{assert.ok(h.map.has(a.uri)&&h.map.has(a.coverUri));validations++;return a;}}),d=doc();h.map.set(d.media.uri,'source');h.map.set('file:///tmp/video','mp4');h.map.set('file:///tmp/cover','jpg');const artifact={schema:'duyona.story.video-export',exportId:'one',format:'mp4',uri:'file:///tmp/video',coverUri:'file:///tmp/cover'};
  const first=await repo.save({...d,videoExport:artifact});assert.equal(first.media.originalUri,d.media.uri);const before=JSON.stringify(await repo.list());fail=true;await assert.rejects(repo.save({...d,videoExport:{...artifact,exportId:'two'}}));assert.equal(JSON.stringify(await repo.list()),before);assert.ok(h.map.has(first.videoExport.uri)&&h.map.has(first.videoExport.coverUri));assert.ok(!h.map.has('file:///documents/video/export-two.mp4'));assert.equal(validations,2);
});
test('video derived artifacts attach without undo entry and are invalidated by edits/undo/redo',()=>{
  let state=storyEditorReducer(createEditorState(doc()),{type:'media',patch:{muted:true}});state=storyEditorReducer(state,{type:'attach-video-export',artifact:{uri:'export.mp4'},sourceUri:'owned-source.mp4',coverUri:'owned-cover.jpg'});assert.equal(state.past.length,1);assert.ok(state.document.videoExport);assert.equal(state.document.media.coverUri,'owned-cover.jpg');assert.equal(state.past[0].media.uri,'owned-source.mp4');const undo=storyEditorReducer(state,{type:'undo'});assert.equal(storyEditorReducer(undo,{type:'redo'}).document.videoExport,null);assert.equal(storyEditorReducer(state,{type:'media',patch:{muted:false}}).document.videoExport,null);
});

test('insufficient disk space fails before overlay capture or native encoding',async()=>{
  const h=harness();h.files.getFreeDiskStorageAsync=async()=>1;const report=await h.manager.exportSequence([doc()]);assert.equal(report.results[0].error.code,'STORAGE');assert.equal(h.calls.length,0);assert.equal(h.map.size,0);
});
