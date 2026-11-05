const test=require('node:test'),assert=require('node:assert/strict');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
const flatten=g=>g.children?g.children.flatMap(flatten):[g];
const input=(h,label)=>h.views.find(v=>v.type==='TextInput'&&v.props.accessibilityLabel===label).props;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function boot(options){const h=createEditorRenderer(options);await h.settle();h.views.find(v=>v.type==='Image'&&v.props.onLoad)?.props.onLoad();await h.settle();return h;}
async function press(h,label){h.button(label).onPress();await h.settle();}
test('compact sticker drawer preserves scene, persists emoji recents, searches categories, and dismisses by backdrop or swipe',async()=>{
 const storage=new Map(),h=await boot({storage});try{
  const before=h.views.find(v=>v.props.testID==='story-editor-scene').props.style[1];
  await press(h,'Sticker ekle');assert.equal(h.button('GIF').disabled,true);
  const panel=h.views.find(v=>v.props.testID==='story-editor-drawer');assert.ok(panel.props.style[1].maxHeight<=380);
  input(h,'Sticker ara').onChangeText('doğa');await h.settle();assert.ok(h.button('🌿'));await press(h,'🌿');
  assert.equal(h.state.document.layers[0].stickerType,'emoji');assert.ok([...storage.values()].some(v=>JSON.parse(v).includes('🌿')));
  await press(h,'Sticker ekle');await press(h,'Son kullanılanlar');assert.ok(h.button('🌿'));await press(h,'Sticker çekmecesini kapat');
  assert.ok(!h.views.some(v=>v.props.testID==='story-editor-drawer'));
  await press(h,'Sticker ekle');const swipe=h.responders.find(p=>p.onMoveShouldSetPanResponder&&!p.onPanResponderGrant);
  assert.equal(swipe.onMoveShouldSetPanResponder(null,{dx:2,dy:20}),true);swipe.onPanResponderRelease(null,{dy:45,vy:.2});await h.settle();
  assert.ok(!h.views.some(v=>v.props.testID==='story-editor-drawer'));assert.deepEqual(h.views.find(v=>v.props.testID==='story-editor-scene').props.style[1],before);
 }finally{h.unmount();}
});
test('poll creation and direct editing preserve transforms, show visual-only disclosure and remain undoable',async()=>{
 const h=await boot();try{
  await press(h,'Sticker ekle');await press(h,'Anket · Görsel');input(h,'Sticker sorusu').onChangeText('Bugün nasılsın?');await h.settle();await press(h,'Görsel sticker ekle');
  const id=h.state.document.layers[0].id;assert.equal(h.state.document.layers[0].payload.interactive,false);
  h.dispatch({type:'update-layer',id,patch:{x:120,y:340,scale:1.5,rotation:.5}});await h.settle();await press(h,'Sticker düzenle');
  input(h,'Sticker sorusu').onChangeText('Yarın için planın?');await h.settle();await press(h,'Görsel sticker ekle');
  const layer=h.state.document.layers[0];assert.equal(layer.id,id);assert.equal(layer.x,120);assert.equal(layer.scale,1.5);assert.equal(layer.rotation,.5);assert.equal(layer.payload.question,'Yarın için planın?');
  assert.ok(h.views.some(v=>v.type==='Text'&&Array.isArray(v.props.children)&&v.props.children.includes('Görsel · ')));
  await press(h,'Geri al');assert.equal(h.state.document.layers[0].payload.question,'Bugün nasılsın?');
 }finally{h.unmount();}
});
test('sticker drag outside deletes on release only, undo restores, cancelled drag never commits',async()=>{
 const h=await boot();try{
  await press(h,'Sticker ekle');await press(h,'✨');const before=structuredClone(h.state.document.layers[0]);
  let pan=flatten(h.gestures.at(-1)).find(g=>g.type==='pan');pan.handlers.start();pan.handlers.update({translationX:-1000,translationY:0});assert.equal(h.state.document.layers.length,1);
  pan.handlers.finalize(null,false);await h.settle();assert.deepEqual(h.state.document.layers[0],before);
  pan=flatten(h.gestures.at(-1)).find(g=>g.type==='pan');const history=h.state.past.length;
  pan.handlers.start();pan.handlers.update({translationX:0,translationY:1000});await h.settle();assert.ok(h.views.some(v=>v.type==='Text'&&v.props.children==='Silmek için bırak'));
  pan.handlers.finalize(null,true);await h.settle();assert.equal(h.state.document.layers.length,0);assert.equal(h.state.past.length,history+1);
  await press(h,'Geri al');assert.deepEqual(h.state.document.layers[0],before);
 }finally{h.unmount();}
});
test('actual mention search cancels stale requests and creates only the selected real API result',async()=>{
 let firstResolve,firstSignal;const requests=[];
 const h=await boot({stickerSearch:{mentions:(q,signal)=>{requests.push(q);if(q==='old'){firstSignal=signal;return new Promise(r=>firstResolve=r);}return Promise.resolve([{id:42,username:'test_new',name:'Test',avatarUri:'https://example.test/42.jpg'}]);}}});
 try{
  await press(h,'Sticker ekle');await press(h,'Mention');input(h,'Kullanıcı adı ara').onChangeText('old');await h.settle();await sleep(370);await h.settle();
  input(h,'Kullanıcı adı ara').onChangeText('new');await h.settle();assert.equal(firstSignal.aborted,true);await sleep(370);await h.settle();
  firstResolve([{id:1,username:'test_old'}]);await h.settle();assert.ok(!h.buttons.some(b=>b.accessibilityLabel==='@test_old kullanıcısını ekle'));
  await press(h,'@test_new kullanıcısını ekle');assert.equal(h.state.document.layers[0].payload.userId,42);assert.deepEqual(requests,['old','new']);
 }finally{h.unmount();}
});
test('locations load only after explicit search and preserve selected place coordinates',async()=>{
 const requests=[];const h=await boot({stickerSearch:{locations:async q=>{requests.push(q);return[{id:'test-place',label:'Test parkı',latitude:41,longitude:29,provider:'test'}];}}});try{
  await press(h,'Sticker ekle');await press(h,'Konum');input(h,'Konum ara').onChangeText('Test parkı');await h.settle();assert.equal(requests.length,0);
  await press(h,'Konumları getir');await sleep(10);await h.settle();await press(h,'Test parkı konumunu ekle');assert.equal(h.state.document.layers[0].payload.latitude,41);
 }finally{h.unmount();}
});
test('marker and neon use distinct shared stroke rendering; brush/color/width changes and erasure are undoable',async()=>{
 const h=await boot();try{
  await press(h,'Çizim araçları');await press(h,'Marker');await press(h,'Renk #B55239');
  const width=h.views.find(v=>v.props.accessibilityLabel==='Fırça kalınlığı');width.props.onAccessibilityAction({nativeEvent:{actionName:'increment'}});await h.settle();
  let draw=h.responders.find(r=>r.onPanResponderGrant);draw.onPanResponderGrant({nativeEvent:{locationX:30,locationY:30}});draw.onPanResponderMove({nativeEvent:{locationX:80,locationY:80}});draw.onPanResponderRelease();await h.settle();
  assert.equal(h.state.document.layers[0].brushKind,'marker');assert.ok(h.views.some(v=>v.type==='Polyline'&&v.props.opacity===.38));
  await press(h,'Neon');draw=h.responders.find(r=>r.onPanResponderGrant);draw.onPanResponderGrant({nativeEvent:{locationX:30,locationY:30}});draw.onPanResponderRelease();await h.settle();assert.equal(h.state.document.layers[1].brushKind,'neon');assert.ok(h.views.some(v=>v.type==='Polyline'&&v.props.opacity===.2));
  await press(h,'Silgi');draw=h.responders.find(r=>r.onPanResponderGrant);draw.onPanResponderGrant({nativeEvent:{locationX:30,locationY:30}});await h.settle();assert.ok(h.views.some(v=>v.type==='Mask'));
  draw.onPanResponderRelease();await h.settle();assert.equal(h.state.document.layers[0].erasures.length,1);assert.equal(h.state.document.layers.length,2);
  await press(h,'Geri al');assert.equal(h.state.document.layers[0].erasures,undefined);await press(h,'İleri al');assert.equal(h.state.document.layers[0].erasures.length,1);
 }finally{h.unmount();}
});
test('photo export waits for mention avatars, uses native emoji fonts and the same eraser masks',async()=>{
 const {adaptPhotoExport}=await import('../modules/stories/export/adapter.js'),{createSticker}=await import('../modules/stories/editor/stickers.js');
 const h=await boot();try{
  const doc={...h.state.document,layers:[createSticker('mention','mention',{id:42,username:'test',avatarUri:'https://example.test/avatar.jpg'}),createSticker('emoji','emoji','🌿'),{id:'ink',type:'drawing',points:[[20,20],[100,100]],strokeWidth:12,brushKind:'neon',erasures:[{points:[[60,60],[60,61]],radius:9}],size:{width:1080,height:1920},x:0,y:0,scale:1,rotation:0,zIndex:5}]};
  const complete=[],errors=[];h.mountPhotoExport({spec:adaptPhotoExport(doc),complete:uri=>complete.push(uri),fail:e=>errors.push(e)});await h.settle();
  for(const v of h.views)v.props.onLayout?.({nativeEvent:{layout:{width:360,height:640}}});await h.settle();
  const imgs=h.views.filter(v=>v.type==='Image'&&v.props.onLoad),avatar=imgs.find(v=>v.props.source?.uri==='https://example.test/avatar.jpg');
  imgs.filter(v=>v!==avatar).forEach(v=>v.props.onLoad());await h.settle();assert.equal(complete.length,0);
  const emoji=h.views.find(v=>v.type==='Text'&&v.props.children==='🌿');assert.equal(emoji.props.style.fontFamily,undefined);assert.equal(emoji.props.allowFontScaling,false);
  assert.ok(h.views.some(v=>v.type==='Mask'));assert.ok(h.views.some(v=>v.type==='Polyline'&&v.props.strokeWidth===18));
  avatar.props.onLoad();await h.settle();assert.equal(complete.length,1);assert.equal(errors.length,0);
 }finally{h.unmount();}
});
test('failed mention avatar reports export failure and cannot produce a falsely complete file',async()=>{
 const {adaptPhotoExport}=await import('../modules/stories/export/adapter.js'),{createSticker}=await import('../modules/stories/editor/stickers.js');const h=await boot();try{
  const errors=[],complete=[];h.mountPhotoExport({spec:adaptPhotoExport({...h.state.document,layers:[createSticker('mention','mention',{id:42,username:'test',avatarUri:'https://example.test/missing.jpg'})]}),complete:x=>complete.push(x),fail:e=>errors.push(e)});await h.settle();
  for(const v of h.views)v.props.onLayout?.({nativeEvent:{layout:{width:360,height:640}}});
  const images=h.views.filter(v=>v.type==='Image'&&v.props.onLoad);images.find(v=>v.props.source?.uri==='https://example.test/missing.jpg').props.onError({error:'404'});images.filter(v=>v.props.source?.uri!=='https://example.test/missing.jpg').forEach(v=>v.props.onLoad());await h.settle();
  assert.match(errors[0].message,/Sticker görseli/);assert.equal(complete.length,0);
 }finally{h.unmount();}
});
