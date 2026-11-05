/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture({owner=1,status=200,size=100,decodeError=false,renderError=false,platform='ios'}={}){
 const calls=[];const native={inspectAsync:async uri=>{calls.push(['decode',uri]);if(decodeError)throw Error('decode');},saveToLibraryAsync:async uri=>{calls.push(['photos',uri]);return'asset-1';}};
 const file={documentDirectory:'file:///Documents/',makeDirectoryAsync:async()=>{},createDownloadResumable:(url,uri,options,progress)=>{calls.push(['download',url,uri,options]);progress({totalBytesWritten:50,totalBytesExpectedToWrite:100});return{downloadAsync:async()=>({status})};},getInfoAsync:async()=>({exists:true,isDirectory:false,size}),copyAsync:async()=>calls.push(['copy'])};
 const deps={'expo-file-system/legacy':file,'react-native':{Platform:{OS:platform}},'expo-image-manipulator':{SaveFormat:{JPEG:'jpeg'},ImageManipulator:{manipulate:()=>({renderAsync:async()=>{if(renderError)throw Error('bad image');return{saveAsync:async()=>({uri:'file:///cache/converted.jpg'}),release:()=>calls.push(['release-image'])};},release:()=>calls.push(['release-context'])})}},'../../../app/src/lib/apiClient':{__esModule:true,default:{get:async()=>({data:{id:owner}})}},'../export/native':{exportNative:()=>native},'./api':{mediaSource:async id=>({uri:`https://api.test/stories/${id}/media`,headers:{Authorization:'Bearer token'}})}};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/saveStory.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 return{calls,save:(author=1,media_type='image')=>m.exports.saveOwnStory(1,author,{id:10,media_type},value=>calls.push(['progress',value]))};
}
test('Save downloads real authenticated media into owned export storage, decodes it, then waits for Photos receipt',async()=>{
 const f=fixture();assert.equal(await f.save(),'asset-1');assert.deepEqual(f.calls.map(c=>c[0]),['download','progress','decode','photos']);assert.equal(f.calls[0][1],'https://api.test/stories/10/media');assert.match(f.calls[0][2],/^file:\/\/\/Documents\/duyona-stories-v1\/exports\//);assert.equal(f.calls[0][3].headers.Authorization,'Bearer token');
});
test('another owner, changed account and unsupported platform cannot download or save',async()=>{
 for(const [options,author]of [[{},2],[{owner:2},1],[{platform:'android'},1]]){const f=fixture(options);await assert.rejects(f.save(author));assert.equal(f.calls.length,0);}
});
test('failed/empty/oversize downloads and undecodable video never call Photos',async()=>{
 for(const options of [{status:403},{size:0},{size:40*1024*1024},{decodeError:true}]){const f=fixture(options);await assert.rejects(f.save(1,'video'));assert.ok(!f.calls.some(c=>c[0]==='photos'));}
});
test('legacy image conversion failure releases its native context and never reports a saved asset',async()=>{
 const f=fixture({decodeError:true,renderError:true});await assert.rejects(f.save(),/bad image/);assert.ok(f.calls.some(c=>c[0]==='release-context'));assert.ok(!f.calls.some(c=>c[0]==='photos'));
});
