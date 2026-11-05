const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./runtime.cjs');
const { publishJob } = load('publish/publisher.ts');
const { capabilities, receipt, uploadReceipt } = load('publish/protocol.ts');
const { createComposition, centeredTransform } = load('core/composition.ts');
function fixture() {
  const composition = createComposition('capture-1', { kind: 'single', asset: { id:'photo',kind:'photo',uri:'file:///source.jpg',width:1080,height:1920 }, transform:centeredTransform(),muted:false });
  const job = { version:1,id:'story-1-capture-1-r0-public',ownerId:1,audience:'public',composition };
  const file = { uri:'file:///output.jpg',mime:'image/jpeg',width:1080,height:1920,bytes:1234,durationMs:null,compositionId:composition.id,revision:0 };
  const story = {id:'42',authorId:'1'}, calls=[];let stored=structuredClone(job), published=null, uploaded=null;
  const io = {
    capabilities:async()=>({ownerId:1,maxBytes:30*1024*1024,video:true,audiences:['public','close_friends']}),
    receipt:async()=>{calls.push('receipt');return published;},
    uploaded:async()=>{calls.push('uploaded');return uploaded;},
    upload:async()=>{calls.push('upload');uploaded=7;return uploaded;},
    publish:async request=>{assert.equal(stored.publishing,true);assert.equal(request.uploadId,7);calls.push('publish');published=story;return story;},
    render:async()=>{calls.push('render');return file;},
    save:async value=>{stored=structuredClone(value);},
  };
  return {job,file,story,calls,io,stored:()=>structuredClone(stored),run:value=>publishJob(value??job,io,new AbortController().signal,()=>{})};
}
test('publish succeeds only after rendered file upload and authoritative receipt, and repeated tap reconciles',async()=>{
  const f=fixture();const first=await f.run();assert.deepEqual(first.story,f.story);assert.deepEqual(f.calls,['receipt','render','uploaded','upload','publish']);
  f.calls.length=0;await f.run(f.stored());assert.deepEqual(f.calls,['receipt']);
});
test('lost publish response reconciles server receipt after restart without rendering/uploading/publishing again',async()=>{
  const f=fixture(), publish=f.io.publish;f.io.publish=async job=>{await publish(job);throw Error('connection lost');};
  await assert.rejects(f.run(),/connection lost/);assert.equal(f.stored().publishing,true);
  f.calls.length=0;const result=await f.run(f.stored());assert.deepEqual(result.story,f.story);assert.deepEqual(f.calls,['receipt']);
});
test('lost upload response looks up same upload and does not create another file',async()=>{
  const f=fixture(), upload=f.io.upload;f.io.upload=async(...args)=>{await upload(...args);throw Error('timeout');};
  await assert.rejects(f.run(),/timeout/);f.calls.length=0;
  await f.run(f.stored());assert.deepEqual(f.calls,['receipt','uploaded','publish']);
});
test('receipt lookup network/auth/deleted errors never become absence and never start a second mutation',async()=>{
  for(const error of ['network','401','410']){const f=fixture();f.io.receipt=async()=>{throw Error(error);};await assert.rejects(f.run(),new RegExp(error));assert.deepEqual(f.calls,[]);}
});
test('account change, unsupported audience and server video restriction block mutation',async()=>{
  const f=fixture();f.io.capabilities=async()=>({ownerId:2,audiences:['public']});await assert.rejects(f.run(),/Hesap değişti/);assert.deepEqual(f.calls,[]);
  f.io.capabilities=async()=>({ownerId:1,audiences:['close_friends']});await assert.rejects(f.run(),/hedef kitle/);assert.deepEqual(f.calls,[]);
  const v=fixture();v.job.composition.background.asset={...v.job.composition.background.asset,kind:'video',durationMs:1000,hasAudio:true};
  v.file.mime='video/mp4';v.file.durationMs=1000;v.io.capabilities=async()=>({ownerId:1,maxBytes:30000000,video:false,audiences:['public']});
  await assert.rejects(v.run(),/video paylaşımı/);assert.ok(!v.calls.includes('upload'));assert.ok(!v.calls.includes('publish'));
});
test('durable save failure prevents publish; missing acknowledged upload is never replaced',async()=>{
  const f=fixture();f.io.save=async job=>{if(job.publishing)throw Error('disk full');};await assert.rejects(f.run(),/disk full/);assert.ok(!f.calls.includes('publish'));
  const g=fixture();g.job.file=g.file;g.job.uploadId=7;await assert.rejects(g.run(),/Çift paylaşımı/);assert.ok(!g.calls.includes('upload'));
});
test('cancel after upload preserves retry identity and never starts publication',async()=>{
  const f=fixture(), abort=new AbortController(), upload=f.io.upload;
  f.io.upload=async(...args)=>{const id=await upload(...args);abort.abort();return id;};
  await assert.rejects(publishJob(f.job,f.io,abort.signal,()=>{}),/EXPORT_CANCELLED/);assert.ok(!f.calls.includes('publish'));assert.equal(f.stored().id,f.job.id);
  f.calls.length=0;await f.run(f.stored());assert.deepEqual(f.calls,['receipt','uploaded','publish']);
});
test('server limits and stale render cannot upload',async()=>{
  const f=fixture();f.file.revision=5;await assert.rejects(f.run(),/stale/);assert.ok(!f.calls.includes('upload'));
  const g=fixture();g.io.capabilities=async()=>({ownerId:1,maxBytes:100,video:true,audiences:['public']});await assert.rejects(g.run(),/boyut sınırını/);assert.ok(!g.calls.includes('upload'));
});
test('protocol rejects success-shaped responses with wrong owner, key, media or lifetime',()=>{
  const caps={protocol_version:1,owner_id:1,max_bytes:31457280,video_supported:true,image_mimes:['image/jpeg'],audiences:[{value:'public',label:'Takipçiler'},{value:'close_friends'}],close_friends_count:2};
  assert.equal(capabilities(caps).publicLabel,'Takipçiler');assert.throws(()=>capabilities({...caps,protocol_version:0}));
  const response={status:'published',owner_id:1,client_publish_id:'key',story_id:42,story:{id:42,user_id:1,media_type:'video',audience:'public',created_at:'2026-11-05T12:00:00Z',expires_at:'2026-11-06T12:00:00Z'}};
  assert.equal(receipt(response,1,'key','public','https://api.test/api').id,'42');
  assert.throws(()=>receipt(response,2,'key','public','https://api.test/api'));
  assert.throws(()=>receipt(response,1,'other','public','https://api.test/api'));
  assert.throws(()=>receipt({...response,story:{...response.story,expires_at:'2026-11-07T12:00:00Z'}},1,'key','public','https://api.test/api'));
  assert.throws(()=>uploadReceipt({id:7,owner_id:1,client_upload_id:'key',mime:'image/jpeg',size:100},1,'key','video/mp4',100));
});
test('interactive publication requires explicit server support before rendering or upload',async()=>{
 const f=fixture();f.job.composition={...f.job.composition,layers:[{id:'mention-1',kind:'sticker',width:.4,height:.07,transform:{x:.5,y:.5,scale:1,rotation:0},content:{kind:'mention',userId:'2',label:'test'}}]};
 await assert.rejects(f.run(),/Backend güncellemesi/);assert.deepEqual(f.calls,['receipt']);
});

test('inline mentions require their own capability even when sticker publishing is available',async()=>{
 const f=fixture(),text=load('editor/tools.ts').newText();
 f.job.composition.layers=[{...text,text:'@deniz',mentions:[{start:0,end:6,userId:'2',username:'deniz'}]}];
 f.io.capabilities=async()=>({ownerId:1,maxBytes:30000000,interactions:true,textMentions:false,video:true,audiences:['public']});
 await assert.rejects(f.run(),/Metin içi/);assert.deepEqual(f.calls,['receipt']);
 f.io.capabilities=async()=>({ownerId:1,maxBytes:30000000,interactions:true,textMentions:true,video:true,audiences:['public']});
 f.io.publish=async request=>{assert.deepEqual(load('viewer/interactions.ts').publicationInteractions(request.composition).items[0].mentions,f.job.composition.layers[0].mentions);return f.story;};
 assert.deepEqual((await f.run()).story,f.story);
});
