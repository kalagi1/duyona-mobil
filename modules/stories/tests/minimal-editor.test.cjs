/* global __dirname */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
const {load}=require('./runtime.cjs');
function editor(video=false,options={}){
 let cursor=0;const hooks=[],effects=[],cleanups=[],listeners=new Set();const calls=[];let playing=options.playing!==false;
 const react={useState:v=>{const i=cursor++;if(!(i in hooks))hooks[i]=typeof v==='function'?v():v;return[hooks[i],v=>{hooks[i]=typeof v==='function'?v(hooks[i]):v;}];},useRef:v=>{const i=cursor++;return hooks[i]??(hooks[i]={current:v});},useCallback:f=>f,useEffect:fn=>{if(options.importTest)effects.push(fn);}};
 const jsx=(type,props)=>({type,props}),rn={AppState:{currentState:'active',addEventListener:(_,fn)=>{listeners.add(fn);return{remove(){listeners.delete(fn);}};}},BackHandler:{addEventListener:()=>({remove(){}})},StyleSheet:{create:v=>v,absoluteFill:{}},useWindowDimensions:()=>({width:390,height:844})};
 for(const n of ['View','Text','Pressable','ScrollView','ActivityIndicator'])rn[n]=n;
 const deps={'./tools':load('editor/tools.ts'),'expo-image-picker':{launchImageLibraryAsync:async()=>{calls.push('picker');return await options.pick();}},'../storage/captures':{persistCollagePhoto:async(_,asset)=>({...asset,uri:'file:///durable.jpg'})},'../feedback/haptics':{storyHaptic(){}},'../storage/compositionWriter':{createCompositionWriter:()=>({write(){},retry(){},dispose(){}})},react,'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':rn,'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:30,bottom:30})},'./history':load('editor/history.ts'),'./objectGesture':load('editor/objectGesture.ts'),'./animation':load('editor/animation.ts'),'../config':load('config.ts'),'../audio/model':load('audio/model.ts'),'../filters/model':load('filters/model.ts'),'../collage/creative/model':load('collage/creative/model.ts'),'../filters/NativePreview':{filtersAvailable:()=>true},'../export/ExportControl':{__esModule:true,default:'ExportControl',useStoryExport:()=>({busy:false,state:null})},'../publish/ShareControls':{__esModule:true,default:'ShareControls',useStoryPublication:()=>({busy:false})}};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../editor/EditorScreen.tsx'),'utf8')+'\nexport {EditorWorkspace};',{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText;
 const m={exports:{}};
 vm.runInNewContext(`(function(require,module,exports){${code}\n})`,{setInterval:()=>0,clearInterval(){}})(name=>deps[name]||{__esModule:true,default:name},m,m.exports);
 const composition=load('core/composition.ts').createComposition('scene',{kind:'single',asset:{kind:'photo',id:'photo',uri:'file:///photo.jpg',width:1080,height:1920},transform:{x:.5,y:.5,scale:1,rotation:0},muted:false});
 if(video)composition.background.asset={...composition.background.asset,kind:'video',durationMs:3000,hasAudio:true};
 const props={session:{id:'session',ownerId:12,composition}};
 const flat=n=>Array.isArray(n)?n.flatMap(flat):!n||typeof n!=='object'?[]:[n,...flat(n.props?.children)];
 function render(){cursor=0;return flat(m.exports.EditorWorkspace(props));}
 function button(label){const node=render().find(n=>n.props?.accessibilityLabel===label||n.props?.label===label);assert.ok(node,label);return node.props;}
 return{render,button,composition,calls,
  attachPlayer(){const ref=render().find(n=>n.props?.uri==='file:///photo.jpg').props.controlRef;ref.current={clock:()=>({playing,time:1}),pause:()=>{playing=false;calls.push('pause');},play:()=>{playing=true;calls.push('play');}};},
  effects(){effects.splice(0).forEach(fn=>{const cleanup=fn();if(cleanup)cleanups.push(cleanup);});},
  dispose(){cleanups.splice(0).forEach(fn=>fn());},
  appState(state){rn.AppState.currentState=state;listeners.forEach(fn=>fn(state));},
 };
}
test('video editor omits trimming and captions while retaining photo import',()=>{
 const f=editor(true);
 assert.ok(f.button('Serbest kolaj fotoğrafı ekle'));
 assert.ok(!f.render().some(node=>['Videoyu düzenle','Altyazılar'].includes(node.props?.label)));
});
test('editor exposes all tools in a vertical rail on the right',()=>{
 const f=editor();
 for(const label of ['Metin ekle','Çıkartma ekle'])assert.ok(f.button(label));
 assert.ok(f.button('Çizim yap'));assert.ok(f.button('Galeriye kaydet'));assert.ok(f.button('Tam ekran önizleme'));
 const rail=f.render().find(n=>n.props?.testID==='story-editor-tools');
 assert.ok(!rail.props.horizontal);
 const style=Object.assign({},...rail.props.style);
 assert.ok(style.right>=0);assert.ok(style.height>44);assert.equal(style.width,52);
});
test('clean preview hides editing and publishing controls and returns to the same scene',()=>{
 const f=editor();f.button('Tam ekran önizleme').onPress();
 const tree=f.render();assert.ok(tree.some(n=>n.props?.accessibilityLabel==='Önizlemeyi kapat'));
 assert.ok(!tree.some(n=>n.type==='ShareControls'));
 const canvas=tree.find(n=>n.props?.testID==='story-editor-canvas');assert.ok(canvas);
 const rail=tree.find(n=>n.type==='ScrollView');assert.equal(rail.props.pointerEvents,'none');
 const historySurface=tree.find(n=>n.props?.asset?.id==='photo');assert.ok(historySurface.props.disabled);
 f.button('Önizlemeyi kapat').onPress();
 assert.ok(f.render().some(n=>n.type==='ShareControls'));
 assert.equal(f.render().find(n=>n.props?.asset?.id==='photo').props.asset.uri,'file:///photo.jpg');
});

test('video collage import resumes after delayed foreground without remounting or replacing its video',async()=>{
 let finish;const f=editor(true,{importTest:true,pick:()=>new Promise(resolve=>{finish=resolve;})});f.attachPlayer();f.effects();
 f.button('Serbest kolaj fotoğrafı ekle').onPress();
 let menu=f.render().find(n=>n.props?.menu?.title==='Serbest kolaja fotoğraf ekle').props;
 menu.onClose();const job=menu.menu.actions.find(a=>a.text==='Galeri').onPress();
 f.appState('inactive');finish({canceled:false,assets:[{uri:'file:///picked.jpg',width:1200,height:800}]});await job;await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(f.calls,['pause','picker']);
 assert.ok(f.render().some(n=>n.props?.layer?.content?.asset?.uri==='file:///durable.jpg'));
 assert.equal(f.render().find(n=>n.props?.uri==='file:///photo.jpg').props.uri,'file:///photo.jpg');
 f.appState('active');assert.deepEqual(f.calls,['pause','picker','play']);
 f.appState('active');assert.equal(f.calls.filter(c=>c==='play').length,1);f.dispose();
});
test('cancelling or failing a collage import releases the lock and preserves a manually paused video',async()=>{
 let attempts=0;const f=editor(true,{playing:false,pick:async()=>{attempts++;if(attempts===1)throw Error('Import failed');return{canceled:true};}});f.attachPlayer();
 for(let i=0;i<2;i++){
  f.button('Serbest kolaj fotoğrafı ekle').onPress();const menu=f.render().find(n=>n.props?.menu?.title==='Serbest kolaja fotoğraf ekle').props;
  menu.onClose();await menu.menu.actions.find(a=>a.text==='Galeri').onPress();await new Promise(resolve=>setImmediate(resolve));
 }
 assert.equal(attempts,2);assert.equal(f.calls.filter(c=>c==='play').length,0);
 assert.ok(!f.render().some(n=>n.props?.children==='Fotoğraflar ekleniyor…'));
});

test('story editor no longer offers adding music or opening the audio import tool',()=>{
 for(const video of [false,true]){
  const f=editor(video);
  assert.ok(!f.render().some(n=>n.props?.label==='Müzik ve ses ekle veya düzenle'));
  assert.ok(!f.render().some(n=>n.type==='../audio/AudioTool'));
  assert.ok(f.button('Serbest kolaj fotoğrafı ekle'));
 }
});
