const test=require('node:test'),assert=require('node:assert/strict');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
async function boot(options){const r=createEditorRenderer(options);await r.settle();const photo=r.views.find(v=>v.type==='Image'&&v.props.onLoad);photo?.props.onLoad();await r.settle();return r;}
function flatten(gesture){return gesture.children?gesture.children.flatMap(flatten):[gesture];}
test('text composer applies real typography styles only on confirmation and undo restores the previous document',async()=>{
 const r=await boot();try{
  r.button('Metin ekle').onPress();await r.settle();r.views.find(v=>v.type==='TextInput'&&v.props.accessibilityLabel==='Hikâye metni').props.onChangeText('İyi ki buradayız');await r.settle();
  r.button('Kalın').onPress();await r.settle();r.button('İtalik').onPress();await r.settle();r.button('Font Duyona').onPress();await r.settle();r.button('Tamam').onPress();await r.settle();
  assert.equal(r.state.document.layers[0].text,'İyi ki buradayız');assert.equal(r.state.document.layers[0].bold,true);assert.equal(r.state.document.layers[0].italic,true);assert.equal(r.state.document.layers[0].fontFamily,'StoryNeo');
  r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);r.button('İleri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,1);
 }finally{r.unmount();await r.settle();}
});
test('sticker creation, ordering, visibility and deletion run through the actual editor UI',async()=>{
 const r=await boot();try{
  r.button('Sticker ekle').onPress();await r.settle();r.button('🌿').onPress();await r.settle();assert.ok(r.state.document.layers[0].id);
  assert.equal(r.state.document.layers[0].type,'sticker');r.button('Öğeyi arkaya taşı').onPress();await r.settle();assert.ok(r.state.document.layers[0].zIndex<r.state.document.media.zIndex);
  r.button('Seçili öğeyi gizle').onPress();await r.settle();assert.equal(r.state.document.layers[0].visible,false);
  r.button('Seçili öğeyi sil').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);
 }finally{r.unmount();await r.settle();}
});
test('pan, pinch and rotation finalize as one undo entry, including a failed recognizer',async()=>{
 const r=await boot();try{
  r.button('Sticker ekle').onPress();await r.settle();r.button('✨').onPress();await r.settle();
  const before=r.state.past.length,all=flatten(r.gestures.at(-1)),pan=all.find(g=>g.type==='pan'),pinch=all.find(g=>g.type==='pinch'),rotation=all.find(g=>g.type==='rotate');
  pan.handlers.start();pan.handlers.update({translationX:40,translationY:20});pinch.handlers.start();pinch.handlers.update({scale:1.5});rotation.handlers.finalize();assert.equal(r.state.past.length,before);
  pan.handlers.finalize();assert.equal(r.state.past.length,before);pinch.handlers.finalize();await r.settle();assert.equal(r.state.past.length,before+1);assert.equal(r.state.document.layers[0].scale,1.5);
 }finally{r.unmount();await r.settle();}
});
test('each media keeps its edits and undo history; the sequence remains in selection order',async()=>{
 const r=await boot({count:2});try{
  r.button('Sticker ekle').onPress();await r.settle();r.button('🤍').onPress();await r.settle();const first=r.state.document.id;
  r.button('2. medyayı düzenle').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);r.button('Medya düzenle').onPress();await r.settle();r.button('9:16 kırp').onPress();await r.settle();
  const second=r.state.document.id;r.button('1. medyayı düzenle').onPress();await r.settle();assert.equal(r.state.document.id,first);assert.equal(r.state.document.layers.length,1);r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);
  assert.deepEqual(r.sequence.map(d=>d.id),[first,second]);
 }finally{r.unmount();await r.settle();}
});
test('video trimming, mute, cover capture and background pause use the actual player integration',async()=>{
 const r=await boot({video:true});try{
  assert.equal(r.players.length,1);assert.equal(r.players[0].playing,true);r.button('Video kırpma ve kapak').onPress();await r.settle();r.button('Video sesini kapat').onPress();await r.settle();assert.equal(r.players[0].muted,true);
  const start=r.views.find(v=>v.props?.accessibilityLabel==='Video başlangıç noktası');start.props.onAccessibilityAction({nativeEvent:{actionName:'increment'}});await r.settle();assert.ok(r.state.document.media.trimStartMs>0);
  r.button('Video kapağı 3').onPress();await r.settle();assert.equal(r.state.document.media.coverUri,'file:///native/generated-cover.jpg');assert.equal(r.calls.covers.length,1);assert.ok(r.calls.thumbnailRequests.some(request=>request.options.maxWidth===1080));
  r.foreground('background');await r.settle();assert.equal(r.players[0].playing,false);r.foreground('active');await r.settle();r.players[0].currentTime=10;r.players[0].emit('timeUpdate',{currentTime:10});assert.ok(r.players[0].currentTime<10);
 }finally{r.unmount();await r.settle();}
});
test('bounded image decoding, local save and the next-stage composition never rewrite the source',async()=>{
 const r=await boot();try{
  assert.equal(r.calls.decoded[0].options.maxWidth,2160);assert.equal(r.calls.decoded[0].options.maxHeight,3840);
  r.button('Taslağı kaydet').onPress();assert.equal(r.calls.saved,1);r.button('Düzenlemeyi tamamla').onPress();assert.equal(r.calls.next[0].source.uri,'file:///real/media-0.jpg');assert.equal(r.calls.next[0].schema,'duyona.story.composition');
 }finally{r.unmount();await r.settle();}assert.ok(r.calls.released>0);
});

test('actual drawing tool batches a stroke, partially erases it, clears, and restores it through undo',async()=>{
 const r=await boot();try{
  r.button('Çizim araçları').onPress();await r.settle();let draw=r.responders.find(p=>p.onPanResponderGrant);
  draw.onPanResponderGrant({nativeEvent:{locationX:10,locationY:10}});draw.onPanResponderMove({nativeEvent:{locationX:100,locationY:100}});await r.settle();draw.onPanResponderRelease();await r.settle();
  assert.equal(r.state.document.layers[0].type,'drawing');assert.equal(r.state.document.layers.length,1);
  r.button('Silgi').onPress();await r.settle();draw=r.responders.find(p=>p.onPanResponderGrant);draw.onPanResponderGrant({nativeEvent:{locationX:55,locationY:55}});draw.onPanResponderRelease();await r.settle();assert.equal(r.state.document.layers.length,1);assert.equal(r.state.document.layers[0].erasures.length,1);
  r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,1);r.button('Temizle').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,1);
 }finally{r.unmount();await r.settle();}
});
test('a cover save finishing after a media switch cannot overwrite the next media',async()=>{
 const r=await boot({video:true,count:2});try{
  let resolve;const pending=new Promise(done=>{resolve=done;});r.setCoverGate(pending);
  r.button('Video kırpma ve kapak').onPress();await r.settle();
  const firstId=r.state.document.id,job=r.button('Video kapağı 2').onPress();await r.settle();r.button('2. medyayı düzenle').onPress();await r.settle();const secondId=r.state.document.id;
  resolve();await job;await r.settle();assert.notEqual(firstId,secondId);assert.equal(r.state.document.media.coverUri,undefined);
  assert.ok(r.calls.actions.some(action=>action.documentId===firstId&&action.patch?.coverUri));
 }finally{r.unmount();await r.settle();}
});

test('video clock updates preserve the same gesture configuration and modal boundaries pause playback',async()=>{
 const r=await boot({video:true});try{
  const gesture=r.gestures[0];r.players[0].emit('timeUpdate',{currentTime:1});await r.settle();assert.equal(r.gestures[0],gesture);
  r.block(true);await r.settle();assert.equal(r.players[0].playing,false);r.block(false);await r.settle();assert.equal(r.players[0].playing,true);
 }finally{r.unmount();await r.settle();}
});
test('the separate photo export scene waits for image, blurred background and layout before capture',async()=>{
 const r=await boot();try{
  const doc={...r.state.document,backgroundBlur:true};r.mountExport(doc);await r.settle();
  r.views.find(v=>v.type==='ViewShot').props.onLayout();await r.settle();
  const images=r.views.filter(v=>v.type==='Image'&&v.props.onLoad);assert.equal(images.length,2);
  images.find(v=>!v.props.blurRadius).props.onLoad();await r.settle();assert.equal(r.calls.exports.length,0);
  images.find(v=>v.props.blurRadius).props.onLoad();await r.settle();assert.equal(r.calls.exports.length,1);assert.equal(r.calls.exports[0].width,1080);assert.equal(r.calls.exports[0].height,1920);assert.equal(r.calls.exported[0],'file:///native/composition.jpg');
 }finally{r.unmount();await r.settle();}
});
test('a hidden media layer does not deadlock the independent photo export',async()=>{
 const r=await boot();try{
  const doc={...r.state.document,media:{...r.state.document.media,visible:false}};r.mountExport(doc);await r.settle();r.views.find(v=>v.type==='ViewShot').props.onLayout();await r.settle();assert.equal(r.calls.exports.length,1);
 }finally{r.unmount();await r.settle();}
});

test('primary next and top save use the existing export boundary without pretending to publish',async()=>{
 const r=await boot();try{
  r.button('Düzenlenmiş medyayı kaydet').onPress();r.button('Düzenlemeyi tamamla').onPress();
  assert.equal(r.calls.next.length,2);assert.equal(r.calls.next[0].schema,'duyona.story.composition');assert.equal(r.calls.next[0].source.uri,r.state.document.media.uri);
  assert.equal(r.calls.shared.length,0);
  r.block(true);await r.settle();assert.equal(r.button('Düzenlemeyi tamamla').disabled,true);
  r.button('Düzenlemeyi tamamla').onPress();assert.equal(r.calls.next.length,2);
 }finally{r.unmount();await r.settle();}
});
test('caption and gallery remain available in a compact drawer; the single-media screen has no thumbnail tray',async()=>{
 const single=await boot();try{
  assert.ok(!single.buttons.some(b=>b.accessibilityLabel==='1. medyayı düzenle'));
  assert.ok(!single.views.some(v=>v.props.accessibilityLabel==='Hikâye açıklaması'));
  single.button('Diğer seçenekler').onPress();await single.settle();single.button('Galeriden medya ekle').onPress();assert.equal(single.calls.added,1);
 }finally{single.unmount();await single.settle();}
 const r=await boot({count:2});try{
  r.button('Diğer seçenekler').onPress();await r.settle();r.views.find(v=>v.props.accessibilityLabel==='Hikâye açıklaması').props.onChangeText('Bugünden bir an');await r.settle();
  assert.equal(r.state.document.caption,'Bugünden bir an');r.button('Araç panelini kapat').onPress();await r.settle();
  r.button('2. medyayı düzenle').onPress();await r.settle();assert.equal(r.state.document.caption,'');
  r.button('1. medyayı düzenle').onPress();await r.settle();assert.equal(r.state.document.caption,'Bugünden bir an');
 }finally{r.unmount();await r.settle();}
});
test('compact tools fit narrow and large screens, overlay the full media scene and preserve canonical coordinates',async()=>{
 for(const [width,height] of [[320,568],[430,932]]){
  const r=await boot({width,height});try{
   for(const label of ['Metin ekle','Sticker ekle','Çizim araçları','Medya düzenle','Düzenlenmiş medyayı kaydet']){
    assert.equal(r.button(label).style[0].width,44);assert.equal(r.button(label).style[0].height,44);
   }
   const scene=r.views.find(v=>v.props.testID==='story-editor-scene').props.style;
   const rail=r.views.find(v=>v.props.testID==='story-editor-tools').props.style[1];
   assert.equal(scene[0].borderRadius,0);assert.ok(scene[1].left>=0&&scene[1].left+scene[1].width<=width);assert.ok(rail.right>=0&&rail.width===44);
   assert.ok(Math.abs(scene[1].width/scene[1].height-9/16)<1e-9);
   assert.deepEqual(r.state.document.canvas,{width:1080,height:1920});
   assert.ok(!r.buttons.some(b=>b.accessibilityLabel==='Katmanlar'));
   r.button('Düzenlemeyi tamamla').onPress();assert.equal(r.calls.next[0].canvas.width,1080);
  }finally{r.unmount();await r.settle();}
 }
});
test('one compact animated drawer opens at a time without resizing the media scene',async()=>{
 const r=await boot();try{
  const frame=()=>r.views.find(v=>v.props.testID==='story-editor-scene').props.style[1];const before={...frame()};
  r.button('Medya düzenle').onPress();await r.settle();assert.deepEqual(frame(),before);let drawer=r.views.filter(v=>v.props.testID==='story-editor-drawer');assert.equal(drawer.length,1);assert.equal(drawer[0].props.entering.duration,160);assert.equal(drawer[0].props.exiting.duration,120);assert.equal(drawer[0].props.entering.reduceMotion,'system');
  r.button('Sticker ekle').onPress();await r.settle();assert.equal(r.views.filter(v=>v.props.testID==='story-editor-drawer').length,1);assert.ok(!r.buttons.some(b=>b.accessibilityLabel==='Orijinal'));
  r.button('Araç panelini kapat').onPress();await r.settle();assert.ok(!r.views.some(v=>v.props.testID==='story-editor-drawer'));assert.deepEqual(frame(),before);
 }finally{r.unmount();await r.settle();}
});
test('unready, busy and blocked states disable export and editing rather than showing false completion',async()=>{
 const r=createEditorRenderer();try{
  await r.settle();assert.equal(r.button('Düzenlemeyi tamamla').disabled,true);r.button('Düzenlemeyi tamamla').onPress();assert.equal(r.calls.next.length,0);
  r.views.find(v=>v.type==='Image'&&v.props.onLoad).props.onLoad();await r.settle();assert.equal(r.button('Düzenlemeyi tamamla').disabled,false);
  r.block(true);await r.settle();for(const label of ['Düzenlemeyi tamamla','Düzenlenmiş medyayı kaydet','Metin ekle','Sticker ekle','Taslağı kaydet'])assert.equal(r.button(label).disabled,true);
 }finally{r.unmount();await r.settle();}
});
test('video timeline is hidden until requested while play/mute remain connected to the existing player',async()=>{
 const r=await boot({video:true,width:320,height:568});try{
  assert.ok(!r.views.some(v=>v.props.accessibilityLabel==='Video başlangıç noktası'));assert.equal(r.players[0].playing,true);
  r.button('Videoyu duraklat').onPress();await r.settle();assert.equal(r.players[0].playing,false);r.button('Videoyu oynat').onPress();await r.settle();assert.equal(r.players[0].playing,true);
  r.button('Video kırpma ve kapak').onPress();await r.settle();assert.ok(r.views.some(v=>v.props.accessibilityLabel==='Video başlangıç noktası'));
  r.button('Araç panelini kapat').onPress();await r.settle();assert.ok(!r.views.some(v=>v.props.accessibilityLabel==='Video başlangıç noktası'));assert.equal(r.state.document.media.trimEndMs,10000);
 }finally{r.unmount();await r.settle();}
});
test('switching to the last media keeps its active thumbnail in view without changing selection order',async()=>{
 const r=await boot({count:10});try{
  const order=r.sequence.map(d=>d.id);r.button('10. medyayı düzenle').onPress();await r.settle();assert.equal(r.state.document.id,order[9]);assert.deepEqual(r.sequence.map(d=>d.id),order);assert.ok(r.calls.scrolled.some(o=>o.x>0&&o.animated===false));assert.equal(r.button('10. medyayı düzenle').accessibilityState.selected,true);
 }finally{r.unmount();await r.settle();}
});
