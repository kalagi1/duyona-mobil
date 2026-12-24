/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
async function fixture(t) {
 const dir=await fs.mkdtemp('/tmp/duyona-audio-storage-');t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const local=p=>new URL(p).pathname,doc=`file://${dir}/documents/`,cache=`file://${dir}/cache/`;
 await fs.mkdir(local(cache),{recursive:true});await fs.writeFile(local(cache+'song.wav'),'source-audio');
 const state={canceled:false,asset:{name:'song.wav',uri:cache+'song.wav'},badDecode:false,owner:12,imports:0};
 const boundary={documentDirectory:doc,cacheDirectory:cache,makeDirectoryAsync:p=>fs.mkdir(local(p),{recursive:true}),getFreeDiskStorageAsync:async()=>1e9,getInfoAsync:async p=>{try{const s=await fs.stat(local(p));return{exists:true,isDirectory:s.isDirectory(),size:s.size};}catch{return{exists:false};}},copyAsync:({from,to})=>fs.copyFile(local(from),local(to)),writeAsStringAsync:(p,s)=>fs.writeFile(local(p),s),readAsStringAsync:p=>fs.readFile(local(p),'utf8'),readDirectoryAsync:p=>fs.readdir(local(p)),deleteAsync:p=>fs.rm(local(p),{force:true,recursive:true})};
 const deps={'expo-file-system/legacy':boundary,'expo-document-picker':{getDocumentAsync:async()=>{state.imports++;return state.canceled?{canceled:true}:{canceled:false,assets:[state.asset]};}},'../export/native':{nativeError:error=>error,exportNative:()=>({audioVersion:1,inspectAudioAsync:async()=>{if(state.badDecode)throw Error('DRM or invalid audio');return{durationMs:6000,title:'Embedded title',artist:'Artist',waveform:Array(80).fill(.3)};}})},'../storage/captures':{readCapture:async(id,owner)=>{if(owner!==state.owner)throw Error('wrong owner');return{id};}},'./model':load('audio/model.ts')};
 const module={exports:{}};const code=ts.transpileModule(await fs.readFile(path.join(__dirname,'../audio/storage.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>deps[name],module,module.exports);
 return{...module.exports,state,boundary,dir};
}
test('picker audio is copied to private session storage and searchable after cache eviction',async t=>{
 const f=await fixture(t),track=await f.importTrack('draft-1',12);assert.ok(track.uri.includes('/draft-1/audio/'));assert.equal(track.title,'Embedded title');
 assert.equal(await fs.readFile(new URL(track.uri),'utf8'),'source-audio');assert.equal((await f.boundary.getInfoAsync(f.state.asset.uri)).exists,false);
 const tracks=await f.listTracks('draft-1',12);assert.deepEqual(tracks,[track]);
 await fs.unlink(new URL(track.uri));assert.deepEqual(await f.listTracks('draft-1',12),[]);
});
test('cancel, account mismatch, invalid decode and malformed imports cannot attach audio',async t=>{
 const f=await fixture(t);await assert.rejects(()=>f.importTrack('draft-1',99),/owner/);assert.equal(f.state.imports,0);
 f.state.canceled=true;assert.equal(await f.importTrack('draft-1',12),null);assert.ok((await f.boundary.getInfoAsync(f.state.asset.uri)).exists);
 f.state.canceled=false;f.state.badDecode=true;await assert.rejects(()=>f.importTrack('draft-1',12),/DRM/);assert.deepEqual(await f.listTracks('draft-1',12),[]);
});
