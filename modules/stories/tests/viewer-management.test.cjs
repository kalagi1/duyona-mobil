/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture(){
 const calls=[];let present=true,owner=1;
 const api={get:async url=>{calls.push(['get',url]);return {data:url==='/profile'?{id:owner}:present?[{items:[{id:10}]}]:[]};},head:async url=>{calls.push(['head',url]);if(!present)throw{response:{status:404}};return{};},delete:async url=>{calls.push(['delete',url]);present=false;return{data:{status:'deleted'}};},post:async(url,payload)=>{calls.push(['post',url,payload]);return{data:{status:'ok'}};},patch:async(url,payload)=>{calls.push(['patch',url,payload]);return{data:{story_id:10,audience:payload.audience}};}};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/management.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{assert.equal(name,'../../../app/src/lib/apiClient');return{__esModule:true,default:api};},m,m.exports);
 return {fn:m.exports,api,calls,setPresent:v=>{present=v;},setOwner:v=>{owner=v;}};
}
test('only the same current owner can call DELETE',async()=>{
 const f=fixture();await assert.rejects(f.fn.deleteStory(1,2,10));assert.equal(f.calls.length,0);
 f.setOwner(2);await assert.rejects(f.fn.deleteStory(1,1,10),/Hesap değişti/);assert.ok(!f.calls.some(c=>c[0]==='delete'));
});
test('lost delete response reconciles server absence; visible Story or auth failure stays an error',async()=>{
 const f=fixture();f.api.delete=async()=>{f.setPresent(false);throw Error('lost');};await f.fn.deleteStory(1,1,10);assert.equal(f.calls.at(-1)[1],'/stories/10/media');
 const g=fixture();g.api.delete=async()=>{throw Error('offline');};await assert.rejects(g.fn.deleteStory(1,1,10),/offline/);
 const denied=fixture();denied.api.delete=async()=>{throw{response:{status:403}};};await assert.rejects(denied.fn.deleteStory(1,1,10));assert.equal(denied.calls.length,1);
});
test('successful delete removes exactly one Story and empty groups from the shared home/profile feed',async()=>{
 const f=fixture();await f.fn.deleteStory(1,1,10);assert.equal(f.calls[1][0],'delete');
 const groups=[{user:{id:1},items:[{id:10},{id:11}]},{user:{id:2},items:[{id:20}]}];
 assert.deepEqual(f.fn.withoutStory(groups,10).map(g=>g.items.map(i=>i.id)),[[11],[20]]);assert.equal(groups[0].items.length,2);
 assert.equal(f.fn.withoutStory([{user:{id:1},items:[{id:10}]}],10).length,0);
});
test('report and audience settings require their real server receipts',async()=>{
 const f=fixture();await f.fn.reportStory(10,'Spam');await f.fn.setStoryAudience(10,'close_friends');
 assert.deepEqual(f.calls.map(c=>c[0]),['post','patch']);
 f.api.patch=async()=>({data:{story_id:11,audience:'close_friends'}});await assert.rejects(f.fn.setStoryAudience(10,'close_friends'));
 f.api.post=async()=>({data:{status:'failed'}});await assert.rejects(f.fn.reportStory(10,'Spam'));
});

test('an expired but existing Story cannot masquerade as a confirmed deletion',async()=>{
 const f=fixture();f.api.delete=async()=>{throw Error('lost');};f.api.head=async()=>{throw{response:{status:403}};};await assert.rejects(f.fn.deleteStory(1,1,10),/lost/);
});
