import test from 'node:test';
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import { createStoryDocument, createEditorState, storyEditorReducer } from '../modules/stories/core/document.js';
import { prepareEditorComposition } from '../modules/stories/editor/prepareComposition.js';
import { adaptPhotoExport, MAX_DECODE_PIXELS } from '../modules/stories/export/adapter.js';
import { buildScenePlan, compareScenePlans, sourceDecodeBounds } from '../modules/stories/export/sceneBuilder.js';
import { inspectImageHeader, validatePhotoFile, base64Bytes } from '../modules/stories/export/validatePhoto.js';
import { createPhotoExportManager } from '../modules/stories/export/manager.js';
import { createNativePhotoRenderer } from '../modules/stories/export/nativeRenderer.js';
import { createExportCancellation } from '../modules/stories/export/cancellation.js';
import { createExportFileScope } from '../modules/stories/export/temporaryFiles.js';
import { createDraftRepository } from '../modules/stories/storage/createDraftRepository.js';
const photo=(id='one')=>{const d=createStoryDocument({uri:`file:///source/${id}.jpg`,type:'image',width:4000,height:3000});return{...d,id,media:{...d.media,id:`${id}-media`}};};
const layer=(id,type,patch={})=>({id,type,x:140,y:330,width:700,height:180,fontSize:76,rotation:.3,scale:1.2,zIndex:2,visible:true,...patch});
test('photo-only adapter consumes the actual editor package and retains an independent snapshot',()=>{
  const doc=photo(),c=prepareEditorComposition(doc),spec=adaptPhotoExport(c);
  assert.deepEqual(spec.output,{width:1080,height:1920,format:'jpg',quality:.96,transparent:false,mimeType:'image/jpeg'});
  assert.deepEqual(spec.document.media.transform,doc.media.transform);c.media.transform.scale=8;assert.equal(spec.document.media.transform.scale,1);
  assert.equal(spec.document.media.uri,doc.media.uri);
});
for(const [name,layers] of [
  ['text styles',[layer('text','text',{text:'Duyona İyi ki 🌿',fontFamily:'StoryDidot',bold:true,italic:true,shadow:true,align:'left',letterSpacing:3,background:'#B55239',color:'#fff'})]],
  ['multiple stickers',['emoji','date','time','location','mention','duyona'].map((kind,i)=>layer(kind,'sticker',{kind,payload:kind,zIndex:i+1}))],
  ['drawing',[layer('ink','drawing',{width:14,strokeWidth:14,size:{width:1080,height:1920},points:[[10,20],[300,450],[700,800]],color:'#B55239'})]],
])test(`${name}: canonical positions, style and order survive scaled export`,()=>{
  const doc={...photo(),layers},spec=adaptPhotoExport(doc),a=buildScenePlan(doc,360),b=buildScenePlan(spec.document,1080);
  assert.deepEqual(compareScenePlans(a,b),{matches:true,differences:[]});
  assert.deepEqual(spec.composition.layers.filter(l=>l.type!=='media'),prepareEditorComposition(doc).layers.filter(l=>l.type!=='media'));
});
test('crop, pan, zoom, rotation, custom canvas and blurred background retain editor geometry',()=>{
  const doc=photo();doc.canvas={width:1080,height:1350};doc.media.crop={x:.1,y:.2,width:.6,height:.7};doc.media.transform={x:-90,y:105,scale:1.7,rotation:.7};doc.backgroundBlur=true;
  const spec=adaptPhotoExport(doc);assert.equal(spec.output.height,1350);
  assert.deepEqual(spec.document.media.crop,doc.media.crop);
  assert.equal(compareScenePlans(buildScenePlan(doc,324),buildScenePlan(spec.document,1080)).matches,true);
  assert.equal(buildScenePlan(doc,324).background.blurRadius,31.5);
  assert.throws(()=>adaptPhotoExport(doc,{width:1080,height:1920}),{code:'ASPECT'});
});
test('hidden layers are omitted, visible order is retained including media behind/above overlays',()=>{
  const doc=photo();doc.layers=[layer('hidden','text',{visible:false}),layer('front','sticker',{zIndex:8}),layer('back','text',{zIndex:-1})];
  assert.deepEqual(adaptPhotoExport(doc).composition.layers.map(l=>l.id),['back','one-media','front']);
  doc.media.visible=false;const spec=adaptPhotoExport(doc);assert.equal(spec.document.media.visible,false);assert.deepEqual(spec.composition.layers.map(l=>l.id),['back','front']);
});
test('transparent outputs select PNG and explicit JPEG/PNG formats work',()=>{
  assert.equal(adaptPhotoExport(photo(),{format:'jpeg'}).output.format,'jpg');
  assert.equal(adaptPhotoExport(photo(),{format:'png'}).output.format,'png');
  for(const background of ['transparent','#0000','#11223344','rgba(0,0,0,0.2)'])assert.equal(adaptPhotoExport({...photo(),background}).output.format,'png');
  const spec=adaptPhotoExport(photo(),{transparent:true});assert.equal(spec.document.background,'transparent');assert.equal(spec.output.format,'png');
});
test('invalid source, malformed package, unsupported video and oversized output fail explicitly',()=>{
  assert.throws(()=>adaptPhotoExport({...photo(),media:{...photo().media,uri:''}}),{code:'SOURCE'});
  assert.throws(()=>adaptPhotoExport({...prepareEditorComposition(photo()),layers:null}),{code:'SCHEMA'});
  assert.throws(()=>adaptPhotoExport({...photo(),media:{...photo().media,type:'video'}}),{code:'VIDEO_OUT_OF_SCOPE'});
  assert.throws(()=>adaptPhotoExport(photo(),{width:8000,height:14222}),{code:'OUTPUT_SIZE'});
});
test('large/rotated/zoomed photo decode bounds stay within the configured pixel budget',()=>{
  for(const [width,height,scale,orientation]of [[12000,9000,8,1],[9000,12000,12,6],[30000,1000,10,null],[1000,30000,10,null]]){
    const doc=photo();doc.media={...doc.media,width,height,transform:{...doc.media.transform,scale}};const spec=adaptPhotoExport(doc);spec.sourceMetadata={orientation};
    const bounds=sourceDecodeBounds(spec);assert.ok(bounds.maxWidth*bounds.maxHeight<=MAX_DECODE_PIXELS);assert.ok(bounds.maxWidth>0&&bounds.maxHeight>0);
  }
});
// Minimal header fixtures exercise the bounded byte parser, not a native codec.
function png(width=1080,height=1920,alpha=true){const b=Buffer.alloc(45);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(width,16);b.writeUInt32BE(height,20);b[24]=8;b[25]=alpha?6:2;Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]).copy(b,33);return b;}
function jpeg(orientation=1){const b=Buffer.from([255,216,255,225,0,34,...Buffer.from('Exif\0\0'),73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,orientation,0,0,0,0,0,0,0,255,192,0,17,8,7,128,4,56,3,1,17,0,2,17,0,3,17,0,255,217]);return b;}
function binaryFiles(bytes){return{getInfoAsync:async()=>({exists:true,size:bytes.length}),readAsStringAsync:async(_,o)=>bytes.subarray(o.position,o.position+o.length).toString('base64')};}
test('JPEG/PNG file bytes verify dimensions, format, alpha, completion and native decode',async()=>{
  let probes=0;for(const [bytes,format]of [[png(),'png'],[jpeg(),'jpg']]){
    const result=await validatePhotoFile('file:///out',{width:1080,height:1920,format},{files:binaryFiles(bytes),decodeProbe:async()=>probes++});assert.equal(result.format,format);assert.equal(result.width,1080);
  }assert.equal(probes,2);assert.equal(inspectImageHeader(jpeg(6)).orientation,6);assert.deepEqual(base64Bytes('AQID'),Uint8Array.from([1,2,3]));
});
test('invalid output, missing/truncated file, non-normalized EXIF and decoder errors are rejected',async()=>{
  const expected={width:1080,height:1920,format:'png'};
  for(const bytes of [png(100,100),Buffer.alloc(45),png().subarray(0,40)])await assert.rejects(validatePhotoFile('x',expected,{files:binaryFiles(bytes),decodeProbe:async()=>{}}),{code:'INVALID_OUTPUT'});
  await assert.rejects(validatePhotoFile('x',expected,{files:binaryFiles(png()),decodeProbe:async()=>{throw Error('decode');}}),{code:'INVALID_OUTPUT'});
  await assert.rejects(validatePhotoFile('x',expected,{files:binaryFiles(png())}),{code:'INVALID_OUTPUT'});
  await assert.rejects(validatePhotoFile('x',{...expected,transparent:true},{files:binaryFiles(png(1080,1920,false)),decodeProbe:async()=>{}}),{code:'INVALID_OUTPUT'});
  await assert.rejects(validatePhotoFile('x',{...expected,format:'jpg'},{files:binaryFiles(jpeg(6)),decodeProbe:async()=>{}}),{code:'INVALID_OUTPUT'});
  await assert.rejects(validatePhotoFile('x',expected,{files:{getInfoAsync:async()=>({exists:false})}}),{code:'INVALID_OUTPUT'});
});
function memoryFiles(){const map=new Map(),deleted=[],copies=[];return{map,deleted,copies,makeDirectoryAsync:async()=>{},getInfoAsync:async uri=>({exists:map.has(uri),size:map.get(uri)?.length||0}),copyAsync:async({from,to})=>{if(!map.has(from))throw Error('missing '+from);copies.push({from,to});map.set(to,map.get(from));},deleteAsync:async uri=>{deleted.push(uri);for(const path of map.keys())if(path===uri||uri.endsWith('/')&&path.startsWith(uri))map.delete(path);}};}
function harness(options={}){
  const files=memoryFiles(),rendered=[],progress=[],saved=[];let active=0,peak=0;
  const renderer={render:async spec=>{active++;peak=Math.max(peak,active);rendered.push(spec);await options.render?.(spec);const uri=`file:///native/${spec.documentId}.jpg`;files.map.set(uri,'rendered');active--;return uri;},release:uri=>files.deleteAsync(uri)};
  const manager=createPhotoExportManager({files,temporaryRoot:'file:///tmp/export/',renderer,makeId:()=> 'batch',yieldTask:async()=>{},validate:async(uri,expected)=>{await options.validate?.(uri);return{...expected,fileSize:200,hasAlphaChannel:false,orientation:1};},persist:async value=>{await options.persist?.(value);const result={...value.original,photoExport:{...value.artifact,uri:`file:///documents/${value.document.id}.jpg`}};saved.push(result);return result;}});
  return{files,manager,rendered,progress,saved,get peak(){return peak;},run:docs=>{for(const doc of docs)if(doc.media.uri!=='missing')files.map.set(doc.media.uri,'source');return manager.exportSequence(docs,{onProgress:p=>progress.push(p)});}};
}
test('multiple photos export serially with own edits, original order, staged file handoff and completed-only progress',async()=>{
  const h=harness(),a=photo('a'),b=photo('b');b.layers=[layer('t','text',{text:'second'})];const report=await h.run([a,b]);
  assert.deepEqual(report.results.map(r=>r.documentId),['a','b']);assert.equal(report.successful,2);assert.equal(h.peak,1);assert.equal(h.rendered[1].document.layers[0].text,'second');assert.equal(a.photoExport,undefined);
  assert.ok(h.progress.filter(p=>p.stage==='saving').every(p=>p.completed<2));assert.equal(h.progress.at(-1).percent,100);
  assert.deepEqual([...h.files.map.keys()].sort(),[a.media.uri,b.media.uri].sort());assert.equal(h.files.copies.length,2);
});
for(const phase of ['source','render','validate','persist'])test(`${phase} failure preserves successful siblings and cleans temporary/native files`,async()=>{
  const options={};if(phase==='render')options.render=async spec=>{if(spec.documentId==='bad')throw Error('render failed');};
  if(phase==='validate')options.validate=async uri=>{if(uri.includes('batch-1'))throw Error('bad output');};
  if(phase==='persist')options.persist=async value=>{if(value.document.id==='bad')throw Error('storage failed');};
  const h=harness(options),docs=[photo('a'),photo('bad'),photo('c')];if(phase==='source')docs[1].media.uri='missing';const before=JSON.stringify(docs),report=await h.run(docs);
  assert.deepEqual(report.results.map(r=>r.status),['success','failed','success']);assert.equal(JSON.stringify(docs),before);assert.ok([...h.files.map.keys()].every(uri=>uri.startsWith('file:///source/')));
});
test('videos are skipped without invoking video rendering or disturbing order',async()=>{
  const h=harness(),v=photo('v');v.media.type='video';const report=await h.run([photo('a'),v,photo('b')]);assert.deepEqual(report.results.map(r=>r.status),['success','skipped','success']);assert.equal(h.rendered.length,2);
});
test('cancellation stops subsequent work and rejects concurrent jobs',async()=>{
  let release,entered;const start=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>release=resolve);const h=harness({render:async()=>{entered();await gate;}});
  const pending=h.run([photo('a'),photo('b')]);await start;await assert.rejects(h.run([photo('c')]),{code:'BUSY'});h.manager.cancel();release();const report=await pending;assert.equal(report.cancelled,2);assert.equal(report.successful,0);assert.ok(![...h.files.map.keys()].some(p=>p.startsWith('file:///native/')));
});
test('native bridge requires mounted host, handles timeout/cancel/unmount and releases late captures',async()=>{
  const released=[],renderer=createNativePhotoRenderer({release:async uri=>released.push(uri),timeoutMs:10});await assert.rejects(renderer.render({}),{code:'NO_RENDERER'});
  const detach=renderer.attach(),signal=createExportCancellation(),pending=renderer.render({},{signal}),job=renderer.getSnapshot();signal.cancel();await assert.rejects(pending,{code:'CANCELLED'});job.complete('late');await new Promise(r=>setImmediate(r));assert.deepEqual(released,['late']);
  await assert.rejects(renderer.render({}),{code:'RENDER_TIMEOUT'});const p=renderer.render({});detach();await assert.rejects(p,{code:'RENDERER_UNMOUNTED'});
});
test('temporary cleanup attempts every owned file even when a native release fails',async()=>{
  const files=memoryFiles(),scope=createExportFileScope(files,'file:///tmp/','job');scope.track('native',async()=>{throw Error('release');});scope.track(scope.path('photo.jpg'));await scope.prepare();assert.deepEqual(await scope.cleanup(),['native']);assert.ok(files.deleted.includes('file:///tmp/job/photo.jpg'));assert.ok(files.deleted.includes('file:///tmp/job/'));assert.throws(()=>scope.path('../source.jpg'));
});
test('persisted export is validated before commit; failed replacement rolls back only new output',async()=>{
  const files=memoryFiles(),storageMap=new Map(),storage={getItem:async k=>storageMap.get(k),setItem:async(k,v)=>storageMap.set(k,v)};let invalid=false;
  const repo=createDraftRepository({files,storage,root:'file:///documents/',validatePhotoExport:async artifact=>{if(invalid)throw Error('invalid copy');assert.ok(files.map.has(artifact.uri));return{width:1080,height:1920};}});
  const doc=photo();files.map.set(doc.media.uri,'original');files.map.set('file:///tmp/output.jpg','output');const artifact={schema:'duyona.story.photo-export',exportId:'first',format:'jpg',uri:'file:///tmp/output.jpg'};
  const saved=await repo.save({...doc,photoExport:artifact});const before=JSON.stringify(await repo.list());invalid=true;
  await assert.rejects(repo.save({...doc,photoExport:{...artifact,exportId:'second'}}));assert.equal(JSON.stringify(await repo.list()),before);assert.ok(files.map.has(saved.photoExport.uri));assert.ok(!files.map.has('file:///documents/one/export-second.jpg'));assert.equal(files.map.get(doc.media.uri),'original');
  invalid=false;const second=await repo.save({...doc,photoExport:{...artifact,exportId:'second'}});assert.ok(files.map.has(second.photoExport.uri));assert.ok(!files.map.has(saved.photoExport.uri));
});
test('successful export rebases history source paths and any new visual edit invalidates derived output',()=>{
  const doc=photo();let state=storyEditorReducer(createEditorState(doc),{type:'media',patch:{transform:{scale:2}}});
  state=storyEditorReducer(state,{type:'attach-photo-export',documentId:doc.id,sourceUri:'file:///documents/source.jpg',artifact:{uri:'file:///documents/output.jpg'}});assert.equal(state.past.length,1);assert.equal(state.past[0].media.uri,'file:///documents/source.jpg');assert.ok(state.document.photoExport);
  const undo=storyEditorReducer(state,{type:'undo'});assert.equal(undo.document.photoExport,null);assert.equal(storyEditorReducer(undo,{type:'redo'}).document.photoExport,null);
  state=storyEditorReducer(state,{type:'patch',patch:{background:'#123456'}});assert.equal(state.document.photoExport,null);
});
test('storage commit failure preserves the prior artifact and removes the newly copied export',async()=>{
  const files=memoryFiles(),values=new Map();let rejectWrite=false;
  const storage={getItem:async k=>values.get(k),setItem:async(k,v)=>{if(rejectWrite)throw Error('disk full');values.set(k,v);}};
  const repo=createDraftRepository({files,storage,root:'file:///documents/',validatePhotoExport:async a=>a}),doc=photo();files.map.set(doc.media.uri,'source');files.map.set('file:///tmp/render.jpg','render');
  const first=await repo.save({...doc,photoExport:{schema:'duyona.story.photo-export',exportId:'first',format:'jpg',uri:'file:///tmp/render.jpg'}});const before=JSON.stringify(await repo.list());rejectWrite=true;
  await assert.rejects(repo.save({...doc,photoExport:{...first.photoExport,exportId:'second',uri:'file:///tmp/render.jpg'}}),/disk full/);assert.equal(JSON.stringify(await repo.list()),before);assert.ok(files.map.has(first.photoExport.uri));assert.ok(!files.map.has('file:///documents/one/export-second.jpg'));
});
