const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./runtime.cjs');
const {newSticker,cycleStickerAppearance,stickerSize,emojiValue}=load('editor/tools.ts');
const {createComposition,centeredTransform,validateComposition}=load('core/composition.ts');
const {createEditorHistory,editHistory}=load('editor/history.ts');
const {publicationInteractions}=load('viewer/interactions.ts');
const location=label=>({kind:'location',placeId:'geonames:745044',label,latitude:41.01,longitude:28.97});
const scene=()=>createComposition('stickers',{kind:'single',asset:{id:'photo',kind:'photo',uri:'file:///a.jpg',width:1080,height:1920},transform:centeredTransform(),muted:false});
test('stickers size to their text, cap long labels, and retain intrinsic height for the export canvas',()=>{
 const small=stickerSize(location('Van')),large=stickerSize(location('İstanbul'));
 assert.ok(small.width<large.width);assert.equal(small.height,large.height);
 const long=stickerSize(location('Çok uzun bir yer adı '.repeat(7)));assert.ok(long.width<=.88&&long.height>small.height);
 const mention=label=>({kind:'mention',userId:'16',label});
 assert.equal(stickerSize(mention('zehrasenaislamoglu')).height,stickerSize(mention('ada')).height);
 assert.equal(stickerSize({kind:'link',url:'https://duyona.com/',label:'Duyona'}).height,small.height);
 assert.equal(stickerSize({kind:'emoji',value:'🧑🏿‍🚀'}).width,.18);
 assert.equal(stickerSize({kind:'emoji',value:'👨‍👩‍👧‍👦'}).width,.18);
});
test('all native keyboard emoji sequences work without a fixed catalog',()=>{
 for(const value of ['🪿','🫨','🫶🏽','🧑🏿‍🚀','👨‍👩‍👧‍👦','🇹🇷','1️⃣','❤️‍🔥','😊 ✨'])assert.equal(emojiValue(value),value);
 for(const value of ['', 'abc', 'hello 😊','123','1'])assert.throws(()=>emojiValue(value));
});
test('tap cycles four appearances, preserving targets, identity and transforms; every style change undoes cleanly',()=>{
 const original={...newSticker(location('İstanbul')),transform:{x:.3,y:.6,scale:1.8,rotation:.4}};
 let state=createEditorHistory({...scene(),layers:[original]});let layer=original;
 for(const appearance of ['clear','brand','dark','paper']){
  const before=state.present.layers[0];layer=cycleStickerAppearance(layer);assert.equal(layer.appearance,appearance);assert.equal(layer.id,original.id);assert.deepEqual(layer.content,original.content);assert.deepEqual(layer.transform,original.transform);
  state=editHistory(state,{type:'put-layer',layer});validateComposition(state.present);
  state=editHistory(state,{type:'undo'});assert.deepEqual(state.present.layers[0],before);state=editHistory(state,{type:'redo'});assert.deepEqual(state.present.layers[0],layer);
 }
});
test('appearance stays baked in the media; backend receives only its supported clickable target and final geometry',()=>{
 const layer=cycleStickerAppearance(newSticker(location('İstanbul')));
 const payload=publicationInteractions({...scene(),layers:[layer]});assert.equal(payload.items[0].width,layer.width);assert.equal(payload.items[0].height,layer.height);assert.equal(payload.items[0].content.placeId,layer.content.placeId);assert.ok(!('appearance'in payload.items[0]));
 assert.throws(()=>validateComposition({...scene(),layers:[{...layer,appearance:'unsupported'}]}));
});
