const test=require('node:test'),assert=require('node:assert/strict');
const {createEditorRenderer}=require('./helpers/story-editor-render.cjs');
async function boot(options){const r=createEditorRenderer(options);await r.settle();r.views.find(v=>v.type==='Image'&&v.props.onLoad)?.props.onLoad();await r.settle();return r;}
const input=r=>r.views.find(v=>v.type==='TextInput'&&v.props.accessibilityLabel==='Hikâye metni').props;
const flatten=gesture=>gesture.children?gesture.children.flatMap(flatten):[gesture];
async function add(r,text){r.button('Metin ekle').onPress();await r.settle();input(r).onChangeText(text);await r.settle();r.button('Tamam').onPress();await r.settle();}

test('transparent scene composer updates input immediately, preserves whitespace and commits one undo entry',async()=>{
 const r=await boot();try{
  const history=r.state.past.length;
  r.button('Metin ekle').onPress();await r.settle();
  const modal=r.views.find(v=>v.type==='Modal');assert.equal(modal.props.transparent,true);assert.equal(modal.props.presentationStyle,'overFullScreen');
  assert.ok(r.views.some(v=>v.type==='Image'));assert.ok(r.calls.fontRequests[0].length>=7);
  const text='  İlk satır\n\nson satır  ';
  input(r).onChangeText(text);await r.settle();assert.equal(input(r).value,text);assert.equal(r.state.past.length,history);assert.equal(r.state.document.layers.length,0);
  r.button('Font Duyona').onPress();await r.settle();r.button('Kalın').onPress();await r.settle();
  r.button('Metin rengi').onPress();await r.settle();r.button('Metin rengi #171416').onPress();await r.settle();
  r.button('Metin arka planı: Yok').onPress();await r.settle();assert.equal(input(r).style[2].backgroundColor,'#FFFFFF');
  r.button('Metin arka planı: Dolu').onPress();await r.settle();assert.equal(input(r).style[2].backgroundColor,'#FFFFFFB3');
  r.button('Hizalama: Orta').onPress();await r.settle();assert.equal(input(r).style[1].textAlign,'right');
  assert.equal(r.state.past.length,history);const done=r.button('Tamam').onPress;done();done();await r.settle();
  const layer=r.state.document.layers[0];assert.equal(layer.text,text);assert.equal(layer.fontFamily,'StoryNeo');assert.equal(layer.color,'#171416');assert.equal(layer.align,'right');assert.equal(layer.background,'#FFFFFFB3');assert.equal(layer.bold,true);
  assert.equal(r.state.past.length,history+1);r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers.length,0);r.button('İleri al').onPress();await r.settle();assert.equal(r.state.document.layers[0].text,text);
 }finally{r.unmount();await r.settle();}
});
test('multiple texts edit independently, preserve position and cancel without changing history',async()=>{
 const r=await boot();try{
  await add(r,'Bir');const firstId=r.state.document.layers[0].id;
  await add(r,'İki');const second={...r.state.document.layers[1]};
  r.dispatch({type:'update-layer',id:firstId,patch:{x:210,y:420}});r.dispatch({type:'select',id:firstId});await r.settle();
  const before=r.state.past.length;
  r.button('Metni düzenle').onPress();await r.settle();input(r).onChangeText('Değişti');await r.settle();r.button('Tamam').onPress();await r.settle();
  assert.equal(r.state.document.layers[0].id,firstId);assert.equal(r.state.document.layers[0].x,210);assert.equal(r.state.document.layers[0].y,420);assert.deepEqual(r.state.document.layers[1],second);assert.equal(r.state.past.length,before+1);
  r.button('Metni düzenle').onPress();await r.settle();input(r).onChangeText('İptal');await r.settle();r.button('Vazgeç').onPress();await r.settle();assert.equal(r.state.document.layers[0].text,'Değişti');assert.equal(r.state.past.length,before+1);
  r.button('Seçili öğeyi sil').onPress();await r.settle();assert.equal(r.state.document.layers.length,1);r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers[0].text,'Değişti');
 }finally{r.unmount();await r.settle();}
});
test('text can be selected, double-tap edited, and moved with simultaneous pinch/rotation as one undo entry',async()=>{
 const r=await boot();try{
  await add(r,'Hareket');
  let all=flatten(r.gestures.at(-1));all.find(g=>g.type==='tap'&&g.taps===2).handlers.end({},true);await r.settle();assert.equal(input(r).value,'Hareket');r.button('Tamam').onPress();await r.settle();
  const before=r.state.past.length;all=flatten(r.gestures.at(-1));
  const pan=all.find(g=>g.type==='pan'),pinch=all.find(g=>g.type==='pinch'),rotate=all.find(g=>g.type==='rotate');
  pan.handlers.start();pan.handlers.update({translationX:100000,translationY:-100000});pinch.handlers.start();pinch.handlers.update({scale:1.2});rotate.handlers.start();rotate.handlers.update({rotation:.4});pan.handlers.finalize();pinch.handlers.finalize();assert.equal(r.state.past.length,before);rotate.handlers.finalize();await r.settle();
  assert.equal(r.state.past.length,before+1);const layer=r.state.document.layers[0];assert.equal(layer.scale,1.2);assert.ok(Math.abs(layer.rotation-.4)<1e-8);assert.ok(layer.x<1080&&layer.y>-1920);
  r.button('Geri al').onPress();await r.settle();assert.equal(r.state.document.layers[0].scale,1);
 }finally{r.unmount();await r.settle();}
});
test('blank and overflowing text cannot commit; size changes and background cycling remain live',async()=>{
 const r=await boot();try{
  r.button('Metin ekle').onPress();await r.settle();input(r).onChangeText('   \n');await r.settle();assert.equal(r.button('Tamam').disabled,true);
  input(r).onChangeText('a\n'.repeat(200));await r.settle();assert.equal(r.button('Tamam').disabled,true);assert.ok(r.views.some(v=>v.props.accessibilityRole==='alert'));
  input(r).onChangeText('Boyut');await r.settle();r.button('Boyut').onPress();await r.settle();const slider=r.views.find(v=>v.props.accessibilityLabel==='Yazı boyutu');slider.props.onAccessibilityAction({nativeEvent:{actionName:'increment'}});await r.settle();assert.ok(input(r).style[1].fontSize>20);
  r.button('Metin arka planı: Yok').onPress();await r.settle();r.button('Metin arka planı: Dolu').onPress();await r.settle();r.button('Metin arka planı: Yarı saydam').onPress();await r.settle();assert.equal(input(r).style[2].backgroundColor,'transparent');assert.equal(r.button('Tamam').disabled,false);
 }finally{r.unmount();await r.settle();}
});
test('iOS and Android keyboard events preserve draft and move only the editing viewport',async()=>{
 for(const platform of ['ios','android']){
  const r=await boot({platform,width:320,height:568});try{
   r.button('Metin ekle').onPress();await r.settle();input(r).onChangeText('Yazı\nDevam');await r.settle();
   assert.ok(r.views.some(v=>v.type==='KeyboardAvoidingView'&&v.props.behavior===(platform==='ios'?'padding':'height')));
   r.keyboard('keyboardDidShow');r.views.find(v=>v.type==='Modal').props.onRequestClose();assert.equal(input(r).value,'Yazı\nDevam');r.keyboard('keyboardDidShow');input(r).onSelectionChange({nativeEvent:{selection:{end:10}}});r.keyboard('keyboardDidHide');r.keyboard('keyboardDidShow');await r.settle();
   assert.equal(input(r).value,'Yazı\nDevam');assert.ok(r.calls.scrolls.length>0);assert.equal(r.state.past.length,0);r.button('Tamam').onPress();await r.settle();assert.equal(r.state.document.layers[0].text,'Yazı\nDevam');
  }finally{r.unmount();await r.settle();}
 }
});
test('export scene uses the same typography, background and whitespace as the saved input',async()=>{
 const r=await boot();try{
  await add(r,'  Export\nmetni  ');
  r.dispatch({type:'update-layer',id:r.state.document.layers[0].id,patch:{color:'#2196F3',background:'#171416B3',fontFamily:'StoryMarker',align:'right',rotation:.2,scale:1.1}});await r.settle();
  const doc=r.state.document;r.mountExport(doc);await r.settle();
  const text=r.views.find(v=>v.type==='Text'&&v.props.children==='  Export\nmetni  ');assert.ok(text);assert.equal(text.props.style.fontFamily,'StoryMarker');assert.equal(text.props.style.textAlign,'right');assert.equal(text.props.style.color,'#2196F3');assert.equal(text.props.allowFontScaling,false);
  assert.ok(r.views.some(v=>v.type==='View'&&v.props.style?.backgroundColor==='#171416B3'));
  r.views.find(v=>v.type==='ViewShot').props.onLayout();r.views.find(v=>v.type==='Image'&&v.props.onLoad).props.onLoad();await r.settle();assert.equal(r.calls.exports.length,1);
 }finally{r.unmount();await r.settle();}
});

test('font readiness gates completion and explicitly focuses the keyboard after fonts are available',async()=>{
 const r=await boot();try{
  let release;const pending=new Promise(resolve=>{release=resolve;});r.setFontGate(pending);
  r.button('Metin ekle').onPress();await r.settle();assert.equal(r.button('Tamam').disabled,true);assert.equal(input(r).editable,false);
  r.button('Tamam').onPress();assert.equal(r.state.document.layers.length,0);
  release();await r.settle();assert.equal(input(r).editable,true);assert.ok(r.calls.focuses>0);
 }finally{r.unmount();await r.settle();}
});
