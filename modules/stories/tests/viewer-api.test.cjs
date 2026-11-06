/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function apiFixture(){
 const calls=[];const user={id:2,name:'Test'},story={id:21,created_at:new Date(Date.now()-1000).toISOString(),expires_at:new Date(Date.now()+3600000).toISOString()};
 const api={get:async url=>{calls.push(['get',url]);return {data:url.includes('publishing-capabilities')?{dm_story_reply_version:1}:[{user,items:[story]}]};},post:async(url,payload)=>{calls.push(['post',url,payload]);return {data:{id:7,participant:{id:2},is_group:false}};}};
 const deps={'@react-native-async-storage/async-storage':{__esModule:true,default:{getItem:async()=> 'secret'}},'../../../app/src/lib/apiClient':{__esModule:true,default:api},'../../../app/src/config/api':{API_CONFIG:{BASE_URL:'https://api.test/api'}},'../../../app/src/services/directMessages':{sendMessage:async payload=>{calls.push(['dm',payload]);return {id:'42'};}},'./feed':load('viewer/feed.ts')};
 const m={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../viewer/api.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(name=>{if(!(name in deps))throw Error(name);return deps[name];},m,m.exports);
 return {functions:m.exports,api,calls,user,story,deps};
}
test('native media credentials go only to the canonical authorized backend route',async()=>{
 const f=apiFixture(),source=await f.functions.mediaSource(21);
 assert.equal(source.uri,'https://api.test/api/stories/21/media');assert.equal(source.headers.Authorization,'Bearer secret');assert.equal(source.useCaching,false);
 const cover=await f.functions.mediaSource(21,'cover');assert.equal(cover.uri,'https://api.test/api/stories/21/cover');assert.equal(cover.headers.Authorization,'Bearer secret');
 f.deps['@react-native-async-storage/async-storage'].default.getItem=async()=>null;
 await assert.rejects(f.functions.mediaSource(21),/giriş/);
});
test('Story reply sends a real DM through existing service with textual Story context',async()=>{
 const f=apiFixture();await f.functions.sendStoryReply(1,f.user,f.story,' hello ',0);
 assert.deepEqual(f.calls.map(c=>c[0]),['get','post','get','dm']);
 assert.equal(f.calls[1][1],'/messages/conversations');assert.equal(f.calls[3][1].conversationId,'7');assert.equal(f.calls[3][1].text,'Hikâyene yanıt · #21\nhello');
 assert.ok(!JSON.stringify(f.calls).includes('/comments'));
});
test('revoked visibility, wrong recipient, local fallback and failed server calls never report a sent reply',async()=>{
 const revoked=apiFixture();revoked.api.get=async()=>({data:[]});await assert.rejects(revoked.functions.sendStoryReply(1,revoked.user,revoked.story,'hi',0));assert.equal(revoked.calls.length,0);
 for(const data of [{id:'local-1',participant:{id:2}},{id:7,participant:{id:3}},{id:7,is_group:true,participant:{id:2}}]){
  const f=apiFixture();f.api.post=async()=>({data});await assert.rejects(f.functions.sendStoryReply(1,f.user,f.story,'hi',0),/alıcısı/);assert.ok(!f.calls.some(c=>c[0]==='dm'));
 }
 const failed=apiFixture();failed.api.post=async()=>{throw Error('offline');};await assert.rejects(failed.functions.sendStoryReply(1,failed.user,failed.story,'hi',0),/offline/);assert.ok(!failed.calls.some(c=>c[0]==='dm'));
});
test('expired Story, self reply and empty text cannot create a conversation',async()=>{
 const f=apiFixture();await assert.rejects(f.functions.sendStoryReply(2,f.user,f.story,'hi',0));
 await assert.rejects(f.functions.sendStoryReply(1,f.user,{...f.story,expires_at:new Date(Date.now()-1).toISOString()},'hi',0));
 await assert.rejects(f.functions.sendStoryReply(1,f.user,f.story,' ',0));assert.equal(f.calls.length,0);
});
test('ambiguous like toggle is sent once, without automatic retry or optimistic success',async()=>{
 const f=apiFixture();let count=0;f.api.post=async()=>{count++;throw Error('lost response');};await assert.rejects(f.functions.toggleLike(21),/lost response/);assert.equal(count,1);
 f.api.post=async()=>({data:{liked:'true'}});await assert.rejects(f.functions.toggleLike(21),/doğrulanamadı/);
});
test('Story DM retries reuse the caller idempotency key through the actual message service',async()=>{
 const f=apiFixture();await f.functions.sendStoryReply(1,f.user,f.story,'hello',0,'story-retry-1');await f.functions.sendStoryReply(1,f.user,f.story,'hello',0,'story-retry-1');
 const messages=f.calls.filter(c=>c[0]==='dm').map(c=>c[1]);assert.equal(messages.length,2);assert.equal(messages[0].clientMessageId,messages[1].clientMessageId);assert.equal(messages[0].text,messages[1].text);
});
