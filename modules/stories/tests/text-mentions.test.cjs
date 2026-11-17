const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {activeMention,insertMention,changeMentionText,validMentions,mentionSegments}=load('editor/mentions.ts');
const {newText,newSticker}=load('editor/tools.ts');
const {createComposition,centeredTransform}=load('core/composition.ts');
const {createEditorHistory,editHistory}=load('editor/history.ts');
const {publicationInteractions,parseInteractions}=load('viewer/interactions.ts');
const background={kind:'single',asset:{id:'p',kind:'photo',uri:'file:///p.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false};
test('@ opens immediately, handles cursor/newlines and rejects email fragments',()=>{
 assert.deepEqual(activeMention('@',{start:1,end:1}),{start:0,end:1,query:''});
 assert.deepEqual(activeMention('Merhaba\n@den',{start:12,end:12}),{start:8,end:12,query:'den'});
 assert.equal(activeMention('x@den',{start:5,end:5}),null);assert.equal(activeMention('@den',{start:0,end:0}),null);
 assert.equal(activeMention('@den',{start:0,end:4}),null);
});
test('multiple mentions preserve real IDs, emoji UTF-16 offsets, line breaks and edits around them',()=>{
 let value=insertMention('✨ @',[],{start:2,end:3},{id:'2',username:'deniz'});
 value=insertMention(value.text+'\n@',value.mentions,{start:value.text.length+1,end:value.text.length+2},{id:'3',username:'sena'});
 assert.equal(value.text,'✨ @deniz \n@sena ');assert.equal(validMentions(value.text,value.mentions),true);
 const shifted=changeMentionText(value.text,'🙂 '+value.text,value.mentions);
 assert.equal(shifted.mentions[0].start,5);assert.equal(shifted.mentions[1].userId,'3');
 const edited=changeMentionText(value.text,value.text.replace('deniz','denizx'),value.mentions);
 assert.deepEqual(edited.mentions.map(m=>m.userId),['3']);
 assert.equal(mentionSegments(value.text,value.mentions).map(s=>s.text).join(''),value.text);
});
test('mention edits, undo/redo and publication keep identity and shared text layout',()=>{
 const data=insertMention('Merhaba @',[],{start:8,end:9},{id:'2',username:'deniz'});
 const layer={...newText(),text:data.text+'\nİyi ki varsın!',mentions:data.mentions};
 let state=createEditorHistory(createComposition('mentions',background));
 state=editHistory(state,{type:'put-layer',layer});
 const payload=publicationInteractions(state.present);assert.deepEqual(parseInteractions(payload),[layer]);
 state=editHistory(state,{type:'delete-layer',id:layer.id});state=editHistory(state,{type:'undo'});
 assert.deepEqual(state.present.layers[0],layer);
 state=editHistory(state,{type:'redo'});assert.equal(state.present.layers.length,0);
 assert.deepEqual(parseInteractions({version:1,items:[{...layer,mentions:[{...data.mentions[0],end:800}]}]}),[]);
});
test('new stickers never replace earlier ones; object budget still allows edits/deletion/undo',()=>{
 let state=createEditorHistory(createComposition('many',background));
 for(let i=0;i<20;i++)state=editHistory(state,{type:'put-layer',layer:newSticker({kind:'emoji',value:'✨'})});
 const ids=state.present.layers.map(x=>x.id);assert.equal(new Set(ids).size,20);
 assert.throws(()=>editHistory(state,{type:'put-layer',layer:newSticker({kind:'emoji',value:'❤️'})}),/20/);
 const first=state.present.layers[0];state=editHistory(state,{type:'put-layer',layer:{...first,transform:{...first.transform,x:.2}}});
 assert.deepEqual(state.present.layers.map(x=>x.id),ids);
 state=editHistory(state,{type:'delete-layer',id:first.id});assert.equal(state.present.layers.length,19);
 state=editHistory(state,{type:'undo'});assert.equal(state.present.layers.length,20);
});

test('plain typed @ usernames resolve to real profile IDs without altering text or UTF-16 offsets',async()=>{
 const {resolveTypedMentions,unlinkedMentions}=load('editor/mentions.ts');
 const text='🙂 Merhaba @deniz,\n@Sena @deniz';const calls=[];
 const mentions=await resolveTypedMentions(text,[],async name=>{calls.push(name);return[{id:'8',username:'denizli'},{id:name.toLowerCase()==='deniz'?'2':'3',username:name.toLowerCase()}];});
 assert.deepEqual(calls,['deniz','Sena']);assert.equal(validMentions(text,mentions),true);
 assert.deepEqual(mentions.map(m=>m.userId),['2','3','2']);
 assert.deepEqual(mentionSegments(text,mentions).filter(s=>s.mention).map(s=>s.text),['@deniz','@Sena','@deniz']);
 assert.equal(unlinkedMentions('mail@deniz.com veya @@deniz').length,0);
 const layer={...newText(),text,mentions};
 assert.deepEqual(parseInteractions(publicationInteractions({...createComposition('typed-mention',background),layers:[layer]})),[layer]);
});
test('typed mention lookup refuses partial usernames, preserves confirmed identities and never guesses a target',async()=>{
 const {resolveTypedMentions}=load('editor/mentions.ts');
 await assert.rejects(()=>resolveTypedMentions('@deniz',[],async()=>[{id:'5',username:'denizli'}]),/bulunamadı/);
 const linked=insertMention('@',[],{start:0,end:1},{id:'42',username:'deniz'});
 const result=await resolveTypedMentions(linked.text,linked.mentions,async()=>{throw Error('Should not look up an existing target');});
 assert.equal(result[0].userId,'42');
});
