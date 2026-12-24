/* global __dirname */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const { load } = require('./runtime.cjs');
const { createComposition, centeredTransform } = load('core/composition.ts');
const { exportPlan, MAX_EXPORT_BYTES } = load('export/plan.ts');
const { newSticker, newText } = load('editor/tools.ts');
const photo = () => createComposition('test', { kind: 'single', asset: { id:'photo',kind:'photo',uri:'file:///source.jpg',width:1080,height:1920 }, transform:centeredTransform(),muted:false });
const gif = () => newSticker({kind:'gif',providerId:'qa',localUri:'file:///a.gif',durationMs:5300});
test('snapshot segmentation preserves drawing plane and exact GIF/text z-order', () => {
  const c = photo(), a = {...newText(),text:'below'}, b = {...newText(),text:'above'}, g = gif();
  c.layers = [a, g, {id:'ink',kind:'stroke',tool:'brush',color:'#fff',width:.01,points:[{x:.2,y:.3}]}, b];
  const p = exportPlan(c);
  assert.equal(p.mime,'video/mp4'); assert.equal(p.durationMs,5300); assert.equal(p.maxBytes,MAX_EXPORT_BYTES);
  assert.deepEqual(p.parts.map(v=>v.kind),['snapshot','gif','snapshot']);
  assert.equal(p.parts[0].snapshot.background,true); assert.equal(p.parts[0].snapshot.drawing,true);
  assert.deepEqual(p.parts[0].snapshot.layers,[a]); assert.deepEqual(p.parts[2].snapshot.layers,[b]);
  assert.equal(p.parts[2].snapshot.background,false); assert.equal(p.parts[2].snapshot.drawing,false);
});
test('photo/collage remain one JPEG; video is native source plus transparent overlays with source duration and mute', () => {
  const c = photo(); assert.equal(exportPlan(c).mime,'image/jpeg'); assert.equal(exportPlan(c).parts.length,1);
  const collage = load('collage/templates.ts').makeCollage([c.background.asset,{...c.background.asset,id:'second'}]);
  assert.equal(exportPlan({...c,background:collage}).mime,'image/jpeg');
  const video = {...c, background:{...c.background, muted:true, asset:{...c.background.asset,kind:'video',uri:'file:///clip.mov',durationMs:12345,hasAudio:true}}};
  const p = exportPlan(video); assert.equal(p.durationMs,12345); assert.equal(p.sourceUri,'file:///clip.mov'); assert.equal(p.muted,true); assert.equal(p.parts[0].snapshot.background,false);
  assert.throws(()=>exportPlan({...c,layers:Array.from({length:7},()=>gif())}),/en fazla 6/);
});
function exporter(native) {
  const released=[], deleted=[];
  const deps={'../core/composition':load('core/composition.ts'),'./contracts':load('export/contracts.ts'),'./plan':load('export/plan.ts'),'./native':{exportNative:()=>native,nativeError:error=>error},'react-native-view-shot':{releaseCapture:uri=>released.push(uri)},'expo-file-system/legacy':{writeAsStringAsync:async()=>{},deleteAsync:async uri=>deleted.push(uri)}};
  const m={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../export/exporter.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name],m,m.exports);
  return {...m.exports,released,deleted};
}
const result={uri:'file:///generated.jpg',mime:'image/jpeg',width:1080,height:1920,bytes:1234,durationMs:null};
test('export snapshots are released, original source stays untouched and validated file metadata is version-bound',async()=>{
  let plan,removed=false;
  const f=exporter({exportAsync:async json=>{plan=JSON.parse(json);return result;},cancel(){},addListener(){return{remove(){removed=true;}};}});
  const c=photo();const file=await f.renderExport(c,async()=> 'file:///snapshot.png',new AbortController().signal,()=>{});
  assert.equal(file.compositionId,c.id); assert.equal(file.revision,c.revision); assert.equal(plan.layers[0].uri,'file:///snapshot.png'); assert.deepEqual(f.released,['file:///snapshot.png']);assert.deepEqual(f.deleted,[]);assert.ok(removed);
});
test('cancel after native completion removes only new outputs and never reports success',async()=>{
  const controller=new AbortController();let cancelled=false;
  const f=exporter({exportAsync:async()=>{controller.abort();return result;},cancel(){cancelled=true;},addListener(){return{remove(){}};}});
  await assert.rejects(f.renderExport(photo(),async()=> 'file:///snapshot.png',controller.signal,()=>{}),/EXPORT_CANCELLED/);
  assert.ok(cancelled);assert.deepEqual(f.deleted,['file:///generated.jpg','file:///generated.jpg.json']);assert.deepEqual(f.released,['file:///snapshot.png']);
});
test('snapshot failure prevents encoding; incompatible native format and oversize output are rejected',async()=>{
  let encoded=false;
  const native={exportAsync:async()=>{encoded=true;return {...result,bytes:MAX_EXPORT_BYTES+1};},cancel(){},addListener(){return{remove(){}};}};
  const f=exporter(native);
  await assert.rejects(f.renderExport(photo(),async()=>{throw Error('image failed');},new AbortController().signal,()=>{}),/image failed/); assert.equal(encoded,false);
  await assert.rejects(f.renderExport(photo(),async()=> 'file:///snapshot.png',new AbortController().signal,()=>{}),/30 MB/);assert.deepEqual(f.deleted,['file:///generated.jpg','file:///generated.jpg.json']);
});


test('iOS view-shot bare paths are encoded as file URLs while cleanup keeps the original path', async () => {
  let plan;
  const f=exporter({exportAsync:async json=>{plan=JSON.parse(json);return result;},cancel(){},addListener(){return{remove(){}};}});
  const path='/var/mobile/tmp/ReactNative/a frame#1.png';
  await f.renderExport(photo(),async()=>path,new AbortController().signal,()=>{});
  assert.equal(plan.layers[0].uri,'file:///var/mobile/tmp/ReactNative/a%20frame%231.png');
  assert.deepEqual(f.released,[path]);
});
test('old native builds fail closed instead of silently dropping music or independent audio gain',async()=>{
 const c=photo(),track={id:'audio-test',uri:'file:///a.wav',title:'Original',artist:'Owner',durationMs:4000,waveform:Array(80).fill(.3)},music={track,startMs:0,endMs:3000,volume:.5,rights:{basis:'owner',confirmedAt:1,version:1}};
 const old=exporter({});await assert.rejects(old.renderExport({...c,music},async()=>{throw Error('must not render');},new AbortController().signal,()=>{}),/güncel iOS/);
 await assert.rejects(old.renderExport({...c,originalVolume:.25},async()=>'',new AbortController().signal,()=>{}),/güncel iOS/);
 let plan;const current=exporter({audioVersion:1,exportAsync:async json=>{plan=JSON.parse(json);return{...result,mime:'video/mp4',uri:'file:///generated.mp4',durationMs:3000,hasAudio:true};},cancel(){},addListener(){return{remove(){}};}});
 const file=await current.renderExport({...c,music},async()=> 'file:///snapshot.png',new AbortController().signal,()=>{});assert.equal(file.hasAudio,true);assert.deepEqual(plan.music,music);assert.equal(plan.durationMs,3000);
});

test('animated snapshots and GIFs keep z-order and timing in the native MP4 plan', async () => {
  const text = { ...newText(), text: 'Animasyon', animation: { enter: 'fade', exit: 'slide', startMs: 500, endMs: 2500 } };
  const sticker = { ...gif(), animation: { enter: 'slide', exit: 'fade', startMs: 900 } };
  const composition = { ...photo(), layers: [text, sticker] };
  const signal = new AbortController().signal;
  await assert.rejects(exporter({}).renderExport(composition, async () => '', signal, () => {}), /güncel iOS/);
  let payload;
  const native = {
    layerAnimationVersion: 1,
    addListener: () => ({ remove() {} }),
    exportAsync: async json => {
      payload = JSON.parse(json);
      return { ...result, mime: 'video/mp4', uri: 'file:///animation.mp4', durationMs: 5300 };
    },
  };
  await exporter(native).renderExport(composition, async () => 'file:///snapshot.png', signal, () => {});
  assert.equal(payload.mime, 'video/mp4');
  assert.deepEqual(payload.layers.map(layer => layer.kind), ['image', 'image', 'gif']);
  assert.deepEqual(payload.layers.map(layer => layer.animation), [undefined, text.animation, sticker.animation]);
});
