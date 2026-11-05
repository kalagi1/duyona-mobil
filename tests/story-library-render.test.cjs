const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const babel=require('@babel/core'),React=require('react');
function screen(file,props={}){
  const slots=[],cache=new Map();let index=0,views=[];
  const hooks={...React,useState(initial){const i=index++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],value=>{slots[i]=typeof value==='function'?value(slots[i]):value;}];},useRef(initial){const i=index++;return slots[i]||(slots[i]={current:initial});}};
  function load(file){if(cache.has(file))return cache.get(file);const mod={exports:{}};const code=babel.transformSync(fs.readFileSync(file,'utf8'),{filename:file,babelrc:false,configFile:false,plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']}).code;
    const req=name=>{
      if(name==='react')return hooks;
      if(name==='react-native')return{View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable',ScrollView:'ScrollView',ActivityIndicator:'ActivityIndicator',useWindowDimensions:()=>({width:320,height:568}),StyleSheet:{create:s=>s,absoluteFill:{},absoluteFillObject:{}}};
      if(name==='expo-image')return{Image:'Image'};
      if(name==='@expo/vector-icons')return{Ionicons:'Icon'};
      if(name==='react-native-safe-area-context')return{useSafeAreaInsets:()=>({top:20,bottom:0})};
      if(name.endsWith('/StoryPage'))return{__esModule:true,default:p=>React.createElement('Page',p,p.children)};
      if(name.endsWith('/AppModal'))return{__esModule:true,default:p=>React.createElement('Modal',p,p.children)};
      if(name.startsWith('.')){let target=path.resolve(path.dirname(file),name);if(!path.extname(target))target=['.js','.jsx'].map(ext=>target+ext).find(fs.existsSync);return load(target);}
      return require(name);
    };
    vm.runInThisContext('(function(require,module,exports){'+code+'\n})',{filename:file})(req,mod,mod.exports);cache.set(file,mod.exports);return mod.exports;
  }
  const Component=load(path.resolve(file)).default;
  function expand(node){if(Array.isArray(node))return node.map(expand);if(!node||typeof node!=='object')return;if(typeof node.type==='function')return expand(node.type(node.props));views.push({type:node.type,...node.props});expand(node.props?.children);}
  const render=()=>{index=0;views=[];expand(Component(props));};
  const button=label=>{const found=views.find(v=>v.type==='Pressable'&&v.accessibilityLabel===label);assert.ok(found,`button ${label}`);return found;};
  render();return{render,button,get views(){return views;},async press(label){await button(label).onPress();render();}};
}
const library='modules/stories/StoryLibraryScreen.jsx',composer='modules/stories/components/StoryCollectionComposer.jsx';
const items=[{id:'a',created_at:'2026-11-02T12:00:00',coverUri:'file:///a.jpg'},{id:'b',created_at:'2026-11-03T12:00:00',coverUri:'file:///b.jpg'}];
test('unavailable archive shows an honest state and offers no fictitious collection save',async()=>{
  const h=screen(library);assert.ok(h.views.some(v=>v.type==='Text'&&v.children==='Bu alan henüz kullanılamıyor.'));
  await h.press('Öne çıkanlar');assert.equal(h.views.filter(v=>v.accessibilityLabel==='Koleksiyonu kaydet').length,0);
  await h.press('Takvim');assert.ok(h.button('Önceki ay'));assert.ok(h.button('Sonraki ay'));
});
test('archive cards forward real records and unavailable data cannot be opened',async()=>{
  let opened;const h=screen(library,{items,available:true,onOpenStory:item=>opened=item});
  const cards=h.views.filter(v=>v.accessibilityLabel==='Arşivdeki hikâyeyi aç');assert.equal(cards.length,2);cards[1].onPress();assert.equal(opened.id,'b');
  const readOnly=screen(library,{items,available:true});assert.equal(readOnly.button('Arşivdeki hikâyeyi aç').disabled,true);
});
test('collection save requires a name and selection, preserves cover, and blocks duplicate submission',async()=>{
  let resolve;const gate=new Promise(done=>resolve=done),saved=[];
  const h=screen(composer,{items,onClose(){},onSave:async value=>{saved.push(value);await gate;}});
  assert.equal(h.button('Koleksiyonu kaydet').disabled,true);
  h.views.find(v=>v.accessibilityLabel==='Koleksiyon adı').onChangeText(' Küçük anlar ');h.render();
  h.views.filter(v=>v.accessibilityLabel==='Koleksiyona hikâye ekle')[1].onLongPress();h.render();
  const commit=h.button('Koleksiyonu kaydet').onPress,pending=commit();commit();h.render();
  assert.equal(saved.length,1);assert.equal(saved[0].name,'Küçük anlar');assert.deepEqual(saved[0].storyIds,['b']);assert.equal(saved[0].coverUri,'file:///b.jpg');
  resolve();await pending;h.render();assert.equal(h.button('Koleksiyonu kaydet').disabled,false);
});
test('collection failure retains the name and selected media for a retry',async()=>{
  const h=screen(composer,{items,onClose(){},collection:{name:'Doğada',storyIds:['a'],coverId:'a'},onSave:async()=>{throw Error('offline');}});
  await h.press('Koleksiyonu kaydet');
  assert.equal(h.views.find(v=>v.accessibilityLabel==='Koleksiyon adı').value,'Doğada');
  assert.ok(h.views.some(v=>v.accessibilityRole==='alert'));
  assert.equal(h.views.filter(v=>v.accessibilityRole==='checkbox'&&v.accessibilityState.checked).length,1);
});
