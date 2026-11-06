const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {validWidget,widgetSize,countdown}=load('stickers/widgets.ts'),{newSticker}=load('editor/tools.ts');
const {createComposition,centeredTransform,validateComposition}=load('core/composition.ts');
const {publicationInteractions,parseInteractions}=load('viewer/interactions.ts');
const {parseWidgetState,validAnswer}=load('viewer/widgetState.ts');
const poll={kind:'poll',label:'Hangisi?',tone:'paper',options:[{id:'a',label:'Bir'},{id:'b',label:'İki'}]};
const widgets=[poll,{kind:'question',label:'Bana sor',tone:'brand'},{kind:'slider',label:'Ne kadar?',tone:'dark',emoji:'🧑🏿‍🚀'},{kind:'countdown',label:'Buluşma',tone:'paper',endsAt:'2027-01-01T12:30:00.000Z'}];
const scene=()=>createComposition('widgets',{kind:'single',asset:{id:'photo',kind:'photo',uri:'file:///a.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false});
test('four widget kinds share canonical layers, natural bounds, theme and publication geometry',()=>{
 const composition={...scene(),layers:widgets.map(c=>({...newSticker(c),transform:{x:.4,y:.6,scale:1.4,rotation:.3}}))};validateComposition(composition);
 const packet=publicationInteractions(composition);assert.equal(packet.items.length,4);
 packet.items.forEach((item,i)=>{assert.deepEqual(item.content,widgets[i]);assert.deepEqual(item.transform,composition.layers[i].transform);assert.deepEqual([item.width,item.height],Object.values(widgetSize(widgets[i])));assert.ok(!('appearance'in item));});
 assert.deepEqual(parseInteractions(packet),packet.items);assert.equal(new Set(packet.items.map(i=>i.id)).size,4);
});
test('poll enforces 2-4 distinct nonempty choices; descriptors reject unknown fields or invalid countdown/emoji',()=>{
 for(const options of [[{id:'a',label:'one'}],Array.from({length:5},(_,i)=>({id:'o-'+i,label:'x'})),[{id:'a',label:'one'},{id:'a',label:'two'}],[{id:'a',label:' '},{id:'b',label:'x'}]])assert.equal(validWidget({...poll,options}),false);
 for(const c of [{...poll,tone:'fake'},{...poll,secret:true},{...widgets[2],emoji:'abc😊'},{...widgets[3],endsAt:'2027-02-31T00:00:00.000Z'}]){assert.equal(validWidget(c),false);assert.throws(()=>validateComposition({...scene(),layers:[newSticker(c)]}));}
 for(const c of widgets)assert.equal(validWidget(c),true);
 assert.equal(validWidget({...widgets[2],emoji:String.fromCodePoint(0x1f3f4,0xe0067,0xe0062,0xe0065,0xe006e,0xe0067,0xe007f)}),true);
 assert.equal(countdown('2027-01-02T12:30:00.000Z',Date.parse('2027-01-01T12:29:59.000Z')),'1g 00:00:01');assert.equal(countdown(widgets[3].endsAt,Date.parse('2028-01-01T00:00:00Z')),'0g 00:00:00');
});
test('response parser checks identity, bounds, result privacy shape and rejects malformed answers',()=>{
 const state={story_id:7,sticker_id:'widget-1',kind:'poll',server_now:'2026-11-05T12:00:00Z',active:true,can_respond:true,mine:null,count:null};
 assert.deepEqual(parseWidgetState(state,7,'widget-1'),{...state,average:undefined});
 for(const bad of [{...state,story_id:8},{...state,mine:{value:.5}},{...state,count:-1},{...state,options:{a:-1}},{...state,average:1.1}])assert.throws(()=>parseWidgetState(bad,7,'widget-1'));
 assert.equal(validAnswer('question',{text:'Merhaba'}),true);assert.equal(validAnswer('question',{text:' '}),false);assert.equal(validAnswer('slider',{value:.75}),true);assert.equal(validAnswer('slider',{value:1.1}),false);assert.equal(validAnswer('poll',{optionId:'a',user_id:1}),false);
});
test('widget publication blocks before render/upload when live backend capability is absent',async()=>{
 const {publishJob}=load('publish/publisher.ts'),{capabilities}=load('publish/protocol.ts');let rendered=false;
 const job={version:1,id:'publish-widget',ownerId:1,audience:'public',composition:{...scene(),layers:[newSticker(poll)]}};
 await assert.rejects(()=>publishJob(job,{capabilities:async()=>({ownerId:1,audiences:['public'],interactions:true,widgets:false}),receipt:async()=>null,render:async()=>{rendered=true;}},new AbortController().signal,()=>{}),/backend güncellemesi/);assert.equal(rendered,false);
 const raw={protocol_version:1,owner_id:1,max_bytes:30000000,image_mimes:['image/jpeg'],audiences:[{value:'public'}],video_supported:true,widgets_version:1};assert.equal(capabilities(raw).widgets,true);assert.equal(capabilities({...raw,widgets_version:0}).widgets,false);
});
test('widget response pagination rejects forged cursors and duplicate response IDs',()=>{
 const response={id:1,user:{id:2,name:'User',username:'user'},answer:{text:'Yanıt'},created_at:'2026-11-06T12:00:00Z'};
 const state={story_id:7,sticker_id:'widget',kind:'question',server_now:'2026-11-06T12:00:00Z',active:true,can_respond:false,mine:null,count:1,responses:[response],next_cursor:1};
 assert.equal(parseWidgetState(state,7,'widget').next_cursor,1);
 for(const bad of [{...state,next_cursor:-1},{...state,next_cursor:2},{...state,responses:[]},{...state,responses:[response,response]}])assert.throws(()=>parseWidgetState(bad,7,'widget'));
});
